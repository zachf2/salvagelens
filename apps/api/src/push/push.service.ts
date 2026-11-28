import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  PushNotificationPayload,
  PushSubscription,
} from '@salvagelens/shared';
import webpush from 'web-push';

import type { Env } from '../config/env.schema';
import { SupabaseService } from '../supabase/supabase.service';

/** @deprecated Prefer PushNotificationPayload; kept for matching call sites. */
export type MatchPushPayload = {
  device_id: string;
  part_label: string;
  org_name: string;
  similarity: number;
};

/**
 * A client counts as present when it last heartbeated `visible: true`
 * within this window. Heartbeat interval on the web client is ~25s.
 */
const PRESENCE_TTL_MS = 60_000;

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private vapidReady = false;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly supabase: SupabaseService,
  ) {}

  private ensureVapid(): void {
    if (this.vapidReady) {
      return;
    }
    webpush.setVapidDetails(
      this.config.get('VAPID_SUBJECT', { infer: true }),
      this.config.get('VAPID_PUBLIC_KEY', { infer: true }),
      this.config.get('VAPID_PRIVATE_KEY', { infer: true }),
    );
    this.vapidReady = true;
  }

  async subscribe(userId: string, sub: PushSubscription): Promise<void> {
    const { error } = await this.supabase.admin.from('push_subscriptions').upsert(
      {
        user_id: userId,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      },
      { onConflict: 'endpoint' },
    );

    if (error) {
      throw new Error(`Failed to save push subscription: ${error.message}`);
    }
  }

  /**
   * Record focus/visibility from a browser tab.
   * Nest uses this to skip Web Push while any recent visible client exists
   * (Realtime HeroUI toasts cover the in-app case).
   */
  async upsertPresence(
    userId: string,
    clientId: string,
    visible: boolean,
  ): Promise<void> {
    const { error } = await this.supabase.admin.from('user_presence').upsert(
      {
        user_id: userId,
        client_id: clientId,
        visible,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,client_id' },
    );

    if (error) {
      throw new Error(`Failed to upsert presence: ${error.message}`);
    }
  }

  /**
   * True when at least one client for this user heartbeated visible within TTL.
   */
  async isUserPresent(userId: string): Promise<boolean> {
    const cutoff = new Date(Date.now() - PRESENCE_TTL_MS).toISOString();
    const { data, error } = await this.supabase.admin
      .from('user_presence')
      .select('client_id')
      .eq('user_id', userId)
      .eq('visible', true)
      .gte('last_seen_at', cutoff)
      .limit(1);

    if (error) {
      this.logger.warn(`Presence check failed: ${error.message}`);
      // Fail open toward push so away users are not silently dropped.
      return false;
    }

    return Boolean(data && data.length > 0);
  }

  /**
   * Send Web Push only when the user is away (no recent visible client).
   * In-app HeroUI toasts handle the focused/visible case.
   */
  async sendNotification(
    userId: string,
    payload: PushNotificationPayload,
  ): Promise<void> {
    const present = await this.isUserPresent(userId);
    if (present) {
      this.logger.debug(
        `Skip push ${payload.kind} for ${userId} — client present (toast covers)`,
      );
      return;
    }

    this.ensureVapid();

    const { data, error } = await this.supabase.admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', userId);

    if (error) {
      this.logger.error(`Load push subscriptions failed: ${error.message}`);
      return;
    }

    if (!data || data.length === 0) {
      this.logger.debug(`No push subscriptions for user ${userId}`);
      return;
    }

    const body = JSON.stringify(payload);

    for (const row of data) {
      try {
        await webpush.sendNotification(
          {
            endpoint: row.endpoint,
            keys: { p256dh: row.p256dh, auth: row.auth },
          },
          body,
        );
      } catch (err) {
        const statusCode =
          err && typeof err === 'object' && 'statusCode' in err
            ? Number((err as { statusCode: unknown }).statusCode)
            : undefined;

        if (statusCode === 410) {
          this.logger.warn(`Removing gone push endpoint ${row.endpoint}`);
          await this.supabase.admin
            .from('push_subscriptions')
            .delete()
            .eq('id', row.id);
        } else {
          this.logger.warn(
            `Push send failed: ${err instanceof Error ? err.message : 'unknown'}`,
          );
        }
      }
    }
  }

  async send(userId: string, payload: MatchPushPayload): Promise<void> {
    await this.sendNotification(userId, {
      kind: 'match',
      title: `Match for ${payload.org_name}`,
      body: `${payload.part_label} is available nearby.`,
      device_id: payload.device_id,
      org_name: payload.org_name,
      part_label: payload.part_label,
      similarity: payload.similarity,
      url: `/catalog?device=${encodeURIComponent(payload.device_id)}`,
    });
  }

  /**
   * Notify the other claim participant of a new chat message (away-only).
   * Caller must already be a participant (enforced in controller/service).
   */
  async notifyClaimChat(input: {
    senderId: string;
    claimId: string;
    preview: string;
    messageId?: string;
  }): Promise<void> {
    const { data: claim, error } = await this.supabase.admin
      .from('claims')
      .select('id, device_id, claimer_id')
      .eq('id', input.claimId)
      .maybeSingle();

    if (error || !claim) {
      this.logger.warn(
        `claim_chat notify: claim missing (${error?.message ?? 'none'})`,
      );
      return;
    }

    const { data: device } = await this.supabase.admin
      .from('devices')
      .select('donor_id')
      .eq('id', claim.device_id)
      .maybeSingle();

    const donorId =
      typeof device?.donor_id === 'string' ? device.donor_id : null;
    if (!donorId) {
      return;
    }

    const participants = new Set([claim.claimer_id as string, donorId]);
    if (!participants.has(input.senderId)) {
      this.logger.warn('claim_chat notify: sender not a participant');
      return;
    }

    const recipientId =
      input.senderId === donorId ? (claim.claimer_id as string) : donorId;

    const preview =
      input.preview.length > 120
        ? `${input.preview.slice(0, 117)}…`
        : input.preview;

    await this.sendNotification(recipientId, {
      kind: 'claim_chat',
      title: 'New claim message',
      body: preview,
      device_id: claim.device_id as string,
      claim_id: input.claimId,
      url: `/claims?device=${encodeURIComponent(claim.device_id as string)}`,
    });
  }
}
