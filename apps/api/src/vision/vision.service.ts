import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import {
  DeviceScanSchema,
  applyHazardGate,
  overrideHazardFromText,
  type DeviceScan,
  type VisionScanRequest,
  type VisionScanResponse,
} from '@salvagelens/shared';
import { generateObject } from 'ai';
import { z } from 'zod';

import type { AuthUser } from '../auth/auth-user';
import type { Env } from '../config/env.schema';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { IfixitService } from '../ifixit/ifixit.service';
import { PushService } from '../push/push.service';
import { SupabaseService } from '../supabase/supabase.service';

const InsertedDeviceSchema = z.object({
  id: z.string().uuid(),
});

/** Pinned Gemini Flash model for salvage vision (prefs / #6). */
const VISION_MODEL_ID = 'gemini-3.8-flash' as const;

/**
 * Gemini 3.8 Flash still spends thinking tokens even at `low`. Multi-frame
 * payloads regularly exceeded the old 90s AbortSignal and surfaced as
 * "operation aborted due to timeout". Cap frames + allow up to 3 minutes
 * (under Railway's ~5 min idle HTTP cutoff).
 */
const VISION_MAX_MODEL_FRAMES = 2;
const VISION_TIMEOUT_MS = 180_000;

/**
 * Schema for generateObject. Looser than DeviceScanSchema so
 * unsupported JSON-Schema constraints (e.g. format:uri on ifixit_guide_url)
 * do not reject the request; we normalize + re-parse after.
 */
const VisionGenerationSchema = DeviceScanSchema.extend({
  ifixit_guide_url: z.string().nullable(),
});

const DATA_URL_PREFIX = /^data:image\/[a-z0-9.+-]+;base64,/i;

function stripDataUrlPrefix(data: string): string {
  return data.replace(DATA_URL_PREFIX, '');
}

function classifyVisionError(err: unknown): {
  reason: string;
  detail: string;
} {
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'unknown';
  const detail = message.slice(0, 280);
  const lower = message.toLowerCase();

  if (
    (err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError')) ||
    lower.includes('aborted due to timeout') ||
    lower.includes('the operation was aborted')
  ) {
    return { reason: 'timeout', detail };
  }
  if (
    lower.includes('api key') ||
    lower.includes('api_key') ||
    lower.includes('unauthorized') ||
    lower.includes('permission denied') ||
    lower.includes('403') ||
    lower.includes('401')
  ) {
    return { reason: 'auth', detail };
  }
  if (
    lower.includes('not found') ||
    lower.includes('404') ||
    lower.includes('is not found') ||
    (lower.includes('model') && lower.includes('does not exist'))
  ) {
    return { reason: 'model_not_found', detail };
  }
  if (
    lower.includes('invalid argument') ||
    lower.includes('invalid_argument') ||
    lower.includes('schema')
  ) {
    return { reason: 'invalid_argument', detail };
  }
  if (lower.includes('resource exhausted') || lower.includes('429') || lower.includes('quota')) {
    return { reason: 'quota', detail };
  }
  return { reason: 'upstream', detail };
}

@Injectable()
export class VisionService {
  private readonly logger = new Logger(VisionService.name);

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly supabase: SupabaseService,
    private readonly ifixit: IfixitService,
    private readonly embeddings: EmbeddingsService,
    private readonly pushService: PushService,
  ) {}

  async scan(
    user: AuthUser,
    request: VisionScanRequest,
  ): Promise<VisionScanResponse> {
    const raw = await this.runGeminiVision(request);
    const withOverride = this.applyHazardPipeline(raw);

    const guideQuery = `${withOverride.brand} ${withOverride.model}`.trim();
    const ifixitUrl = await this.ifixit.findGuideUrl(guideQuery);
    const gated: DeviceScan = {
      ...withOverride,
      ifixit_guide_url: ifixitUrl,
    };

    // Persist device + photo first, then return so the client can navigate.
    // Embeddings / parts / wishlist matching run in the background — previously
    // sequential Gemini embeds blocked the HTTP response long enough that the
    // UI never got device_id even though the row was already inserted.
    const deviceId = await this.persistScan(user.id, gated, request);

    void this.finalizeScanAsync(deviceId, gated).catch((err: unknown) => {
      this.logger.error(
        `finalizeScanAsync failed for ${deviceId}: ${err instanceof Error ? err.message : 'unknown'}`,
      );
    });

    // Away-only: if the scanner left the tab, presence-gated push deep-links
    // to the new device. Visible clients get the HeroUI toast instead.
    const label = `${gated.brand} ${gated.model}`.trim() || 'Device';
    void this.pushService
      .sendNotification(user.id, {
        kind: 'scan_finished',
        title: 'Scan finished',
        body: `${label} is in your inventory.`,
        device_id: deviceId,
        url: `/devices/${deviceId}`,
      })
      .catch((err: unknown) => {
        this.logger.warn(
          `scan_finished push failed: ${err instanceof Error ? err.message : 'unknown'}`,
        );
      });

    return {
      ...gated,
      device_id: deviceId,
    };
  }

  /** Pure hazard pipeline for unit tests. */
  applyHazardPipeline(scan: DeviceScan): DeviceScan {
    const forced = overrideHazardFromText({
      brand: scan.brand,
      model: scan.model,
      components: scan.open_chassis_components,
      labels: scan.salvageable_parts.map((p) => p.label),
    });

    const merged: DeviceScan =
      forced !== null
        ? {
            ...scan,
            hazard_tier: forced,
          }
        : scan;

    return applyHazardGate(merged);
  }

  private async runGeminiVision(
    request: VisionScanRequest,
  ): Promise<DeviceScan> {
    const apiKey = this.config.get('GOOGLE_GENERATIVE_AI_API_KEY', {
      infer: true,
    });
    const google = createGoogleGenerativeAI({ apiKey });

    const framesForModel = request.frames_base64.slice(
      0,
      VISION_MAX_MODEL_FRAMES,
    );
    if (request.frames_base64.length > VISION_MAX_MODEL_FRAMES) {
      this.logger.log(
        `Vision using first ${VISION_MAX_MODEL_FRAMES}/${request.frames_base64.length} frames for Gemini`,
      );
    }

    const imageParts = framesForModel.map((data) => ({
      type: 'image' as const,
      image: stripDataUrlPrefix(data),
      mediaType: request.mime_type,
    }));

    try {
      // gemini-3.8-flash defaults to medium thinking; keep low for scan UX.
      // structuredOutputs:false avoids Google rejecting Zod→JSON Schema
      // features our DeviceScan shape may emit ("invalid argument").
      // Cast args: AI SDK 5 + Zod 3 hits TS2589 on generateObject generics.
      type VisionGen = z.infer<typeof VisionGenerationSchema>;
      const result = (await generateObject({
        model: google(VISION_MODEL_ID),
        schema: VisionGenerationSchema,
        abortSignal: AbortSignal.timeout(VISION_TIMEOUT_MS),
        providerOptions: {
          google: {
            structuredOutputs: false,
            thinkingConfig: {
              thinkingLevel: 'low',
            },
          },
        },
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: [
                  'Identify this e-waste device for salvage harvesting.',
                  'Return a single JSON object matching the schema fields.',
                  'Set hazard_tier carefully: HIGH_VOLTAGE_LOCKOUT for CRT, microwave, UPS lead-acid, swollen LiPo, laser-printer fuser;',
                  'BATTERY_CAUTION for intact batteries; SAFE_LOW_VOLTAGE otherwise.',
                  'If HIGH_VOLTAGE_LOCKOUT, teardown_steps must be an empty array.',
                  'ifixit_guide_url may be null (prefer null over inventing a URL).',
                  'salvageable_parts.kind must be one of MOTOR,BATTERY,DISPLAY,PSU,SENSOR,PCB,OTHER.',
                ].join(' '),
              },
              ...imageParts,
            ],
          },
        ],
      } as never)) as { object: VisionGen };

      const object = result.object;
      const ifixit =
        object.ifixit_guide_url &&
        /^https?:\/\//i.test(object.ifixit_guide_url)
          ? object.ifixit_guide_url
          : null;

      return DeviceScanSchema.parse({
        ...object,
        ifixit_guide_url: ifixit,
      });
    } catch (err) {
      const { reason, detail } = classifyVisionError(err);
      this.logger.error(
        `Gemini vision failed (model=${VISION_MODEL_ID}, reason=${reason}): ${detail}`,
      );
      // Include reason/detail so the web UI / Network tab shows the real cause
      // without needing Railway log access (no secrets in these strings).
      throw new HttpException(
        {
          message: 'Vision model failed',
          model: VISION_MODEL_ID,
          reason,
          detail,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  private async persistScan(
    donorId: string,
    scan: DeviceScan,
    request: VisionScanRequest,
  ): Promise<string> {
    const location =
      request.lat !== undefined && request.lng !== undefined
        ? `SRID=4326;POINT(${request.lng} ${request.lat})`
        : null;

    const { data: deviceRow, error: deviceErr } = await this.supabase.admin
      .from('devices')
      .insert({
        donor_id: donorId,
        brand: scan.brand,
        model: scan.model,
        hazard_tier: scan.hazard_tier,
        status: 'UNLISTED',
        weight_kg: scan.estimated_weight_kg,
        value_usd: scan.estimated_total_value_usd,
        teardown_steps: scan.teardown_steps,
        location,
        scan_payload: scan,
      })
      .select('id')
      .single();

    if (deviceErr || !deviceRow) {
      throw new HttpException(
        deviceErr?.message ?? 'Failed to insert device',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const device = InsertedDeviceSchema.parse(deviceRow);

    const imageUrl = await this.uploadScanImage(
      donorId,
      device.id,
      request,
    );
    if (imageUrl) {
      const { error: imageErr } = await this.supabase.admin
        .from('devices')
        .update({ image_url: imageUrl })
        .eq('id', device.id);
      if (imageErr) {
        this.logger.warn(
          `Failed to set image_url for ${device.id}: ${imageErr.message}`,
        );
      }
    }

    return device.id;
  }

  /**
   * Embed parts + insert inferred_parts — after the client already has
   * device_id. Wishlist matching runs on publish (catalog list), not scan.
   */
  private async finalizeScanAsync(
    deviceId: string,
    scan: DeviceScan,
  ): Promise<void> {
    await this.persistInferredParts(deviceId, scan);
  }

  private async persistInferredParts(
    deviceId: string,
    scan: DeviceScan,
  ): Promise<void> {
    if (scan.salvageable_parts.length === 0) {
      return;
    }

    const partRows = [];
    for (const part of scan.salvageable_parts) {
      const embedding = await this.embeddings.embedText(part.label);
      partRows.push({
        device_id: deviceId,
        kind: part.kind,
        label: part.label,
        salvage_probability: part.salvage_probability,
        estimated_value_usd: part.estimated_value_usd,
        embedding,
      });
    }

    const { error: partsErr } = await this.supabase.admin
      .from('inferred_parts')
      .insert(partRows);

    if (partsErr) {
      throw new Error(partsErr.message);
    }
  }

  /** Upload first frame to public device-images bucket; return public URL. */
  private async uploadScanImage(
    donorId: string,
    deviceId: string,
    request: VisionScanRequest,
  ): Promise<string | null> {
    const frame = request.frames_base64[0];
    if (!frame) {
      return null;
    }

    try {
      const buffer = Buffer.from(frame, 'base64');
      const ext =
        request.mime_type === 'image/png'
          ? 'png'
          : request.mime_type === 'image/webp'
            ? 'webp'
            : 'jpg';
      const path = `${donorId}/${deviceId}.${ext}`;

      const { error } = await this.supabase.admin.storage
        .from('device-images')
        .upload(path, buffer, {
          contentType: request.mime_type,
          upsert: true,
        });

      if (error) {
        this.logger.warn(`device-images upload failed: ${error.message}`);
        return null;
      }

      const { data } = this.supabase.admin.storage
        .from('device-images')
        .getPublicUrl(path);

      return data.publicUrl ?? null;
    } catch (err) {
      this.logger.warn(
        `device-images upload error: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      return null;
    }
  }
}
