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

  async sendNotification(
    userId: string,
    payload: PushNotificationPayload,
  ): Promise<void> {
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
}
