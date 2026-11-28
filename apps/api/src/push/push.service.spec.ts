import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PushService } from './push.service';
import type { SupabaseService } from '../supabase/supabase.service';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';

vi.mock('web-push', () => ({
  default: {
    setVapidDetails: vi.fn(),
    sendNotification: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('PushService presence gating', () => {
  let fromMock: ReturnType<typeof vi.fn>;
  let service: PushService;
  let sendNotificationSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    fromMock = vi.fn();
    const supabase = {
      admin: { from: fromMock },
    } as unknown as SupabaseService;
    const config = {
      get: (key: string) => {
        const map: Record<string, string> = {
          VAPID_SUBJECT: 'mailto:test@example.com',
          VAPID_PUBLIC_KEY: 'pub',
          VAPID_PRIVATE_KEY: 'priv',
        };
        return map[key];
      },
    } as unknown as ConfigService<Env, true>;
    service = new PushService(config, supabase);

    const webpush = await import('web-push');
    sendNotificationSpy = webpush.default.sendNotification as unknown as ReturnType<
      typeof vi.fn
    >;
    sendNotificationSpy.mockClear();
  });

  it('skips Web Push when a visible client heartbeated recently', async () => {
    fromMock.mockImplementation((table: string) => {
      if (table === 'user_presence') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                gte: () => ({
                  limit: async () => ({
                    data: [{ client_id: 'tab-1' }],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`unexpected ${table}`);
    });

    await service.sendNotification('user-1', {
      kind: 'claim_on_yours',
      title: 'Claim request on your device',
      body: 'Needs approval',
      device_id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      url: '/claims',
    });

    expect(sendNotificationSpy).not.toHaveBeenCalled();
  });

  it('sends Web Push when user is away (no present clients)', async () => {
    fromMock.mockImplementation((table: string) => {
      if (table === 'user_presence') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                gte: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'push_subscriptions') {
        return {
          select: () => ({
            eq: async () => ({
              data: [
                {
                  id: 'sub-1',
                  endpoint: 'https://push.example/endpoint',
                  p256dh: 'p',
                  auth: 'a',
                },
              ],
              error: null,
            }),
          }),
        };
      }
      throw new Error(`unexpected ${table}`);
    });

    await service.sendNotification('user-1', {
      kind: 'scan_finished',
      title: 'Scan finished',
      body: 'Device is in your inventory.',
      device_id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      url: '/devices/cccccccc-cccc-cccc-cccc-cccccccccccc',
    });

    expect(sendNotificationSpy).toHaveBeenCalledTimes(1);
  });
});
