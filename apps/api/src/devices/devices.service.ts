import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  DeviceScanSchema,
  HazardTierSchema,
  applyHazardGate,
  type DeviceContentUpdate,
  type DevicePublishRequest,
  type DeviceScan,
  type SalvageablePart,
} from '@salvagelens/shared';
import { z } from 'zod';

import type { AuthUser } from '../auth/auth-user';
import { EmbeddingsService } from '../embeddings/embeddings.service';
import { MatchingService } from '../matching/matching.service';
import { SupabaseService } from '../supabase/supabase.service';

const StoredDeviceSchema = z.object({
  donor_id: z.string().uuid(),
  hazard_tier: HazardTierSchema,
  brand: z.string(),
  model: z.string(),
  weight_kg: z.union([z.number(), z.string()]),
  value_usd: z.union([z.number(), z.string()]),
  teardown_steps: z.array(z.string()).nullable().optional(),
  scan_payload: z.unknown().nullable().optional(),
});

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly matching: MatchingService,
    private readonly embeddings: EmbeddingsService,
  ) {}

  async publish(
    user: AuthUser,
    deviceId: string,
    body: DevicePublishRequest,
  ): Promise<{ ok: true; device_id: string }> {
    const client = this.supabase.asUser(user.accessToken);
    const { error } = await client.rpc('publish_device', {
      p_device_id: deviceId,
      p_lat: body.lat,
      p_lng: body.lng,
      p_label: body.label ?? null,
      p_hide_until_approved: body.hide_until_approved,
    });

    if (error) {
      throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
    }

    void this.matching.matchAndNotify(deviceId).catch((err: unknown) => {
      this.logger.error(
        `matchAndNotify failed for ${deviceId}: ${err instanceof Error ? err.message : 'unknown'}`,
      );
    });

    return { ok: true, device_id: z.string().uuid().parse(deviceId) };
  }

  async updateContent(
    user: AuthUser,
    deviceId: string,
    body: DeviceContentUpdate,
  ): Promise<{ ok: true; scan: DeviceScan }> {
    const { data, error } = await this.supabase.admin
      .from('devices')
      .select(
        'donor_id, hazard_tier, brand, model, weight_kg, value_usd, teardown_steps, scan_payload',
      )
      .eq('id', deviceId)
      .maybeSingle();

    if (error) {
      throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
    }
    if (!data) {
      throw new HttpException('Device not found', HttpStatus.NOT_FOUND);
    }

    const stored = StoredDeviceSchema.parse(data);
    if (stored.donor_id !== user.id) {
      throw new HttpException(
        'You can only edit your own device',
        HttpStatus.FORBIDDEN,
      );
    }

    const current = this.scanFromStored(stored);
    const nextScan = applyHazardGate(
      DeviceScanSchema.parse({
        ...current,
        brand: body.brand,
        model: body.model,
        estimated_weight_kg: body.estimated_weight_kg,
        estimated_total_value_usd: body.estimated_total_value_usd,
        teardown_steps: body.teardown_steps,
        salvageable_parts: body.salvageable_parts,
        hazard_tier: current.hazard_tier,
      }),
    );

    const partsChanged = !partsMatch(
      current.salvageable_parts,
      nextScan.salvageable_parts,
    );
    const partRows = partsChanged
      ? await this.embedParts(deviceId, nextScan.salvageable_parts)
      : null;

    const { error: updateError } = await this.supabase.admin
      .from('devices')
      .update({
        brand: nextScan.brand,
        model: nextScan.model,
        weight_kg: nextScan.estimated_weight_kg,
        value_usd: nextScan.estimated_total_value_usd,
        teardown_steps: nextScan.teardown_steps,
        scan_payload: nextScan,
      })
      .eq('id', deviceId);

    if (updateError) {
      throw new HttpException(updateError.message, HttpStatus.BAD_REQUEST);
    }

    if (partRows) {
      const { error: deleteError } = await this.supabase.admin
        .from('inferred_parts')
        .delete()
        .eq('device_id', deviceId);
      if (deleteError) {
        throw new HttpException(deleteError.message, HttpStatus.BAD_REQUEST);
      }
      if (partRows.length > 0) {
        const { error: insertError } = await this.supabase.admin
          .from('inferred_parts')
          .insert(partRows);
        if (insertError) {
          throw new HttpException(insertError.message, HttpStatus.BAD_REQUEST);
        }
      }
    }

    return { ok: true, scan: nextScan };
  }

  private scanFromStored(stored: z.infer<typeof StoredDeviceSchema>): DeviceScan {
    const parsed = DeviceScanSchema.safeParse(stored.scan_payload);
    if (parsed.success) {
      return {
        ...parsed.data,
        hazard_tier: stored.hazard_tier,
      };
    }
    return {
      brand: stored.brand,
      model: stored.model,
      open_chassis_components: [],
      has_persistent_storage: false,
      estimated_weight_kg: Number(stored.weight_kg),
      salvageable_parts: [],
      hazard_tier: stored.hazard_tier,
      teardown_steps: stored.teardown_steps ?? [],
      ifixit_guide_url: null,
      estimated_total_value_usd: Number(stored.value_usd),
    };
  }

  private async embedParts(
    deviceId: string,
    parts: SalvageablePart[],
  ): Promise<
    Array<{
      device_id: string;
      kind: SalvageablePart['kind'];
      label: string;
      salvage_probability: number;
      estimated_value_usd: number;
      embedding: number[];
    }>
  > {
    const rows = [];
    for (const part of parts) {
      try {
        const embedding = await this.embeddings.embedText(part.label);
        rows.push({
          device_id: deviceId,
          kind: part.kind,
          label: part.label,
          salvage_probability: part.salvage_probability,
          estimated_value_usd: part.estimated_value_usd,
          embedding,
        });
      } catch (err) {
        this.logger.error(
          `embed failed for ${deviceId}: ${err instanceof Error ? err.message : 'unknown'}`,
        );
        throw new HttpException(
          'Could not update parts right now',
          HttpStatus.BAD_GATEWAY,
        );
      }
    }
    return rows;
  }
}

function partsMatch(left: SalvageablePart[], right: SalvageablePart[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((part, index) => {
    const other = right[index];
    return (
      other !== undefined &&
      part.kind === other.kind &&
      part.label === other.label &&
      part.salvage_probability === other.salvage_probability &&
      part.estimated_value_usd === other.estimated_value_usd
    );
  });
}
