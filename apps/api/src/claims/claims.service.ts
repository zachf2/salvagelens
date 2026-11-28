import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type {
  ClaimCompleteRequest,
  ClaimCreateRequest,
  ClaimDTO,
} from '@salvagelens/shared';
import { ClaimCreateResultSchema } from '@salvagelens/shared';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

import type { AuthUser } from '../auth/auth-user';
import { PushService } from '../push/push.service';
import { SupabaseService } from '../supabase/supabase.service';

const CreateClaimRpcRowSchema = z.object({
  claim_id: z.string().uuid(),
  handoff_pin: z
    .string()
    .regex(/^\d{4}$/)
    .nullable()
    .optional(),
  expires_at: z.string(),
});

const ApproveClaimRpcRowSchema = z.object({
  claim_id: z.string().uuid(),
  handoff_pin: z.string().regex(/^\d{4}$/),
  expires_at: z.string(),
});

const ClaimRowSchema = z.object({
  id: z.string().uuid(),
  device_id: z.string().uuid(),
  claimer_id: z.string().uuid(),
  handoff_pin_hash: z.string().nullable(),
  status: z.enum([
    'PENDING_APPROVAL',
    'ACTIVE',
    'COMPLETED',
    'EXPIRED',
    'CANCELLED',
  ]),
  expires_at: z.string(),
  created_at: z.string(),
});

const DeviceImpactSchema = z.object({
  weight_kg: z.union([z.number(), z.string()]),
  value_usd: z.union([z.number(), z.string()]),
});

type AttemptBucket = {
  timestamps: number[];
};

@Injectable()
export class ClaimsService {
  private readonly logger = new Logger(ClaimsService.name);
  private readonly pinAttempts = new Map<string, AttemptBucket>();
  private static readonly MAX_ATTEMPTS = 5;
  private static readonly WINDOW_MS = 15 * 60 * 1000;

  constructor(
    private readonly supabase: SupabaseService,
    private readonly pushService: PushService,
  ) {}

  async create(user: AuthUser, body: ClaimCreateRequest): Promise<ClaimDTO> {
    const client = this.supabase.asUser(user.accessToken);
    const { data, error } = await client.rpc('create_claim', {
      p_device_id: body.device_id,
    });

    if (error) {
      throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
    }

    const row = Array.isArray(data) ? data[0] : data;
    const parsed = CreateClaimRpcRowSchema.safeParse(row);
    if (!parsed.success) {
      throw new HttpException(
        'Unexpected create_claim response',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const { data: claimRow, error: claimErr } = await this.supabase.admin
      .from('claims')
      .select('id, device_id, claimer_id, status, expires_at, created_at')
      .eq('id', parsed.data.claim_id)
      .maybeSingle();

    void this.notifyDonorOfClaimRequest(
      body.device_id,
      parsed.data.claim_id,
    ).catch((err: unknown) => {
      this.logger.warn(
        `claim_on_yours push failed: ${err instanceof Error ? err.message : 'unknown'}`,
      );
    });

    if (claimErr || !claimRow) {
      const dto = ClaimCreateResultSchema.parse({
        id: parsed.data.claim_id,
        device_id: body.device_id,
        claimer_id: user.id,
        handoff_pin: parsed.data.handoff_pin ?? null,
        status: 'PENDING_APPROVAL',
        expires_at: new Date(parsed.data.expires_at).toISOString(),
        created_at: new Date().toISOString(),
      });
      return dto;
    }

    return ClaimCreateResultSchema.parse({
      id: claimRow.id,
      device_id: claimRow.device_id,
      claimer_id: claimRow.claimer_id,
      handoff_pin: parsed.data.handoff_pin ?? null,
      status: claimRow.status,
      expires_at: new Date(claimRow.expires_at).toISOString(),
      created_at: new Date(claimRow.created_at).toISOString(),
    });
  }

  async approve(user: AuthUser, claimId: string): Promise<ClaimDTO> {
    const client = this.supabase.asUser(user.accessToken);
    const { data, error } = await client.rpc('approve_claim', {
      p_claim_id: claimId,
    });

    if (error) {
      throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
    }

    const row = Array.isArray(data) ? data[0] : data;
    const parsed = ApproveClaimRpcRowSchema.safeParse(row);
    if (!parsed.success) {
      throw new HttpException(
        'Unexpected approve_claim response',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const { data: claimRow, error: claimErr } = await this.supabase.admin
      .from('claims')
      .select('id, device_id, claimer_id, status, expires_at, created_at')
      .eq('id', parsed.data.claim_id)
      .maybeSingle();

    if (claimErr || !claimRow) {
      throw new HttpException(
        claimErr?.message ?? 'Claim missing after approve',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    void this.notifyClaimerOfDecision(claimRow.claimer_id, claimRow.device_id, claimId, true).catch(
      (err: unknown) => {
        this.logger.warn(
          `claim_approved push failed: ${err instanceof Error ? err.message : 'unknown'}`,
        );
      },
    );

    return ClaimCreateResultSchema.parse({
      id: claimRow.id,
      device_id: claimRow.device_id,
      claimer_id: claimRow.claimer_id,
      handoff_pin: parsed.data.handoff_pin,
      status: claimRow.status,
      expires_at: new Date(claimRow.expires_at).toISOString(),
      created_at: new Date(claimRow.created_at).toISOString(),
    });
  }

  async reject(user: AuthUser, claimId: string): Promise<{ ok: true }> {
    const client = this.supabase.asUser(user.accessToken);
    const { error } = await client.rpc('reject_claim', {
      p_claim_id: claimId,
    });

    if (error) {
      throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
    }

    const { data: claimRow } = await this.supabase.admin
      .from('claims')
      .select('claimer_id, device_id')
      .eq('id', claimId)
      .maybeSingle();

    if (claimRow?.claimer_id && claimRow.device_id) {
      void this.notifyClaimerOfDecision(
        claimRow.claimer_id,
        claimRow.device_id,
        claimId,
        false,
      ).catch((err: unknown) => {
        this.logger.warn(
          `claim_rejected push failed: ${err instanceof Error ? err.message : 'unknown'}`,
        );
      });
    }

    return { ok: true };
  }

  async complete(
    user: AuthUser,
    claimId: string,
    body: ClaimCompleteRequest,
  ): Promise<{ ok: true }> {
    this.assertRateLimit(claimId);

    const { data, error } = await this.supabase.admin
      .from('claims')
      .select(
        'id, device_id, claimer_id, handoff_pin_hash, status, expires_at, created_at',
      )
      .eq('id', claimId)
      .maybeSingle();

    if (error) {
      throw new HttpException(error.message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
    if (!data) {
      throw new NotFoundException('Claim not found');
    }

    const claim = ClaimRowSchema.parse(data);
    if (claim.claimer_id !== user.id) {
      throw new ForbiddenException('Not your claim');
    }
    if (claim.status !== 'ACTIVE') {
      throw new HttpException('Claim is not active', HttpStatus.CONFLICT);
    }
    if (!claim.handoff_pin_hash) {
      throw new HttpException(
        'Claim has no handoff PIN',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const pinOk = await bcrypt.compare(body.pin, claim.handoff_pin_hash);
    if (!pinOk) {
      this.recordFailedAttempt(claimId);
      throw new ForbiddenException('Invalid handoff PIN');
    }

    this.pinAttempts.delete(claimId);

    const { data: device, error: deviceErr } = await this.supabase.admin
      .from('devices')
      .select('weight_kg, value_usd')
      .eq('id', claim.device_id)
      .maybeSingle();

    if (deviceErr || !device) {
      throw new HttpException(
        deviceErr?.message ?? 'Device missing for claim',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const impact = DeviceImpactSchema.parse(device);
    const kg = Number(impact.weight_kg);
    const value = Number(impact.value_usd);

    const { error: claimUpdateErr } = await this.supabase.admin
      .from('claims')
      .update({ status: 'COMPLETED' })
      .eq('id', claimId)
      .eq('status', 'ACTIVE');

    if (claimUpdateErr) {
      throw new HttpException(
        claimUpdateErr.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const { error: deviceUpdateErr } = await this.supabase.admin
      .from('devices')
      .update({ status: 'HANDED_OFF' })
      .eq('id', claim.device_id);

    if (deviceUpdateErr) {
      throw new HttpException(
        deviceUpdateErr.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    const { error: impactErr } = await this.supabase.admin
      .from('impact_events')
      .insert({
        device_id: claim.device_id,
        claim_id: claimId,
        kg_diverted: kg,
        value_saved_usd: value,
        org_name: null,
      });

    if (impactErr) {
      this.logger.error(`impact_events insert failed: ${impactErr.message}`);
      throw new HttpException(
        impactErr.message,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    void this.notifyDonorOfHandoff(claim.device_id, claimId).catch(
      (err: unknown) => {
        this.logger.warn(
          `handoff_complete push failed: ${err instanceof Error ? err.message : 'unknown'}`,
        );
      },
    );

    return { ok: true };
  }

  /** Demo helper: force-release expired claims without waiting for cron. */
  async releaseExpired(): Promise<{ released: number }> {
    return this.expireOpenClaims();
  }

  @Cron('*/15 * * * *')
  async handleExpiryCron(): Promise<void> {
    try {
      await this.notifyExpiringClaims();
      await this.notifyDepotReminders();
      const result = await this.expireOpenClaims();
      if (result.released > 0) {
        this.logger.log(`Expired ${result.released} claim(s)`);
      }
    } catch (err) {
      this.logger.error(
        `Claim expiry cron failed: ${err instanceof Error ? err.message : 'unknown'}`,
      );
    }
  }

  async expireOpenClaims(): Promise<{ released: number }> {
    const nowIso = new Date().toISOString();
    const { data, error } = await this.supabase.admin
      .from('claims')
      .select('id, device_id, status')
      .in('status', ['ACTIVE', 'PENDING_APPROVAL'])
      .lt('expires_at', nowIso);

    if (error) {
      throw new Error(error.message);
    }

    if (!data || data.length === 0) {
      return { released: 0 };
    }

    let released = 0;
    for (const row of data) {
      const claimId = z.string().uuid().parse(row.id);
      const deviceId = z.string().uuid().parse(row.device_id);
      const priorStatus = z
        .enum(['ACTIVE', 'PENDING_APPROVAL'])
        .parse(row.status);

      const { error: cErr } = await this.supabase.admin
        .from('claims')
        .update({ status: 'EXPIRED' })
        .eq('id', claimId)
        .eq('status', priorStatus);

      if (cErr) {
        this.logger.warn(`Failed to expire claim ${claimId}: ${cErr.message}`);
        continue;
      }

      if (priorStatus === 'ACTIVE') {
        const { error: dErr } = await this.supabase.admin
          .from('devices')
          .update({ status: 'AVAILABLE' })
          .eq('id', deviceId)
          .eq('status', 'CLAIMED');

        if (dErr) {
          this.logger.warn(
            `Failed to release device ${deviceId}: ${dErr.message}`,
          );
        }
      }

      released += 1;
    }

    return { released };
  }

  /** @deprecated Use expireOpenClaims — kept for existing tests. */
  async expireActiveClaims(): Promise<{ released: number }> {
    return this.expireOpenClaims();
  }

  /** Test helper: verify PIN against hash (mirrors complete path). */
  async verifyPin(pin: string, hash: string): Promise<boolean> {
    return bcrypt.compare(pin, hash);
  }

  private async notifyDonorOfClaimRequest(
    deviceId: string,
    claimId: string,
  ): Promise<void> {
    const { data: device } = await this.supabase.admin
      .from('devices')
      .select('donor_id, brand, model')
      .eq('id', deviceId)
      .maybeSingle();

    if (!device?.donor_id) {
      return;
    }

    const label = `${device.brand ?? 'Device'} ${device.model ?? ''}`.trim();
    await this.pushService.sendNotification(device.donor_id, {
      kind: 'claim_on_yours',
      title: 'Claim request on your device',
      body: `${label} has a pending claim request. Approve or reject it.`,
      device_id: deviceId,
      claim_id: claimId,
      url: `/claims?device=${encodeURIComponent(deviceId)}`,
    });
  }

  private async notifyClaimerOfDecision(
    claimerId: string,
    deviceId: string,
    claimId: string,
    approved: boolean,
  ): Promise<void> {
    await this.pushService.sendNotification(claimerId, {
      kind: approved ? 'claim_approved' : 'claim_rejected',
      title: approved ? 'Claim approved' : 'Claim rejected',
      body: approved
        ? 'The owner approved your claim. Meet for handoff with the PIN they share.'
        : 'The owner rejected your claim request.',
      device_id: deviceId,
      claim_id: claimId,
      url: `/claims?device=${encodeURIComponent(deviceId)}`,
    });
  }

  private async notifyDonorOfHandoff(
    deviceId: string,
    claimId: string,
  ): Promise<void> {
    const { data: device } = await this.supabase.admin
      .from('devices')
      .select('donor_id')
      .eq('id', deviceId)
      .maybeSingle();

    if (!device?.donor_id) {
      return;
    }

    await this.pushService.sendNotification(device.donor_id, {
      kind: 'handoff_complete',
      title: 'Handoff complete',
      body: 'The claim is archived off live feeds.',
      device_id: deviceId,
      claim_id: claimId,
      url: '/impact',
    });
  }

  /** Remind donors with lockouts still marked DROPOFF_ROUTED after 24h. */
  private async notifyDepotReminders(): Promise<void> {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await this.supabase.admin
      .from('devices')
      .select('id, donor_id, brand, model')
      .eq('status', 'DROPOFF_ROUTED')
      .eq('hazard_tier', 'HIGH_VOLTAGE_LOCKOUT')
      .lt('created_at', cutoff);

    if (error) {
      this.logger.warn(`Depot-reminder query failed: ${error.message}`);
      return;
    }

    for (const row of data ?? []) {
      const deviceId = z.string().uuid().parse(row.id);
      const donorId = z.string().uuid().parse(row.donor_id);
      const label = `${row.brand ?? 'Device'} ${row.model ?? ''}`.trim();
      await this.pushService.sendNotification(donorId, {
        kind: 'depot_reminder',
        title: 'Depot drop-off reminder',
        body: `${label} is still marked for certified drop-off.`,
        device_id: deviceId,
        url: `/depots?from=lockout&device=${encodeURIComponent(deviceId)}`,
      });
    }
  }

  /** Remind claimers whose ACTIVE claim expires within 2 hours. */
  private async notifyExpiringClaims(): Promise<void> {
    const now = Date.now();
    const soon = new Date(now + 2 * 60 * 60 * 1000).toISOString();
    const nowIso = new Date(now).toISOString();

    const { data, error } = await this.supabase.admin
      .from('claims')
      .select('id, device_id, claimer_id, expires_at')
      .eq('status', 'ACTIVE')
      .gt('expires_at', nowIso)
      .lte('expires_at', soon);

    if (error) {
      this.logger.warn(`Expiring-claim query failed: ${error.message}`);
      return;
    }

    for (const row of data ?? []) {
      const claimId = z.string().uuid().parse(row.id);
      const deviceId = z.string().uuid().parse(row.device_id);
      const claimerId = z.string().uuid().parse(row.claimer_id);
      await this.pushService.sendNotification(claimerId, {
        kind: 'claim_expiring',
        title: 'Claim expiring soon',
        body: 'Your claim expires within 2 hours. Complete handoff or it will release.',
        device_id: deviceId,
        claim_id: claimId,
        url: `/claims?device=${encodeURIComponent(deviceId)}`,
      });
    }
  }

  private assertRateLimit(claimId: string): void {
    const bucket = this.pinAttempts.get(claimId);
    if (!bucket) {
      return;
    }
    const cutoff = Date.now() - ClaimsService.WINDOW_MS;
    bucket.timestamps = bucket.timestamps.filter((t) => t >= cutoff);
    if (bucket.timestamps.length >= ClaimsService.MAX_ATTEMPTS) {
      throw new HttpException(
        'Too many PIN attempts; try again later',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private recordFailedAttempt(claimId: string): void {
    const bucket = this.pinAttempts.get(claimId) ?? { timestamps: [] };
    bucket.timestamps.push(Date.now());
    this.pinAttempts.set(claimId, bucket);
  }
}
