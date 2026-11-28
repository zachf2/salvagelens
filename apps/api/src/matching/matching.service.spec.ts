import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MatchingService } from './matching.service';
import type { PushService } from '../push/push.service';
import type { SupabaseService } from '../supabase/supabase.service';

describe('MatchingService', () => {
  const deviceId = '11111111-1111-1111-1111-111111111111';
  const ownerId = '22222222-2222-2222-2222-222222222222';

  let rpc: ReturnType<typeof vi.fn>;
  let fromMock: ReturnType<typeof vi.fn>;
  let pushSend: ReturnType<typeof vi.fn>;
  let service: MatchingService;

  beforeEach(() => {
    rpc = vi.fn();
    pushSend = vi.fn().mockResolvedValue(undefined);

    const maybeSingle = vi.fn().mockResolvedValue({
      data: { status: 'AVAILABLE', hazard_tier: 'SAFE_LOW_VOLTAGE' },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    fromMock = vi.fn().mockReturnValue({ select });

    const supabase = {
      admin: { rpc, from: fromMock },
    } as unknown as SupabaseService;

    const push = {
      send: pushSend,
    } as unknown as PushService;

    service = new MatchingService(supabase, push);
  });

  it('calls match RPC then PushService.send for each match', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          wishlist_id: '33333333-3333-3333-3333-333333333333',
          org_name: 'Sudbury Robotics Club',
          similarity: 0.91,
          part_label: 'NEMA-17 stepper',
          owner_id: ownerId,
        },
      ],
      error: null,
    });

    const matches = await service.matchAndNotify(deviceId);

    expect(rpc).toHaveBeenCalledWith('match_device_to_wishlists', {
      p_device_id: deviceId,
    });
    expect(matches).toHaveLength(1);
    expect(pushSend).toHaveBeenCalledWith(ownerId, {
      device_id: deviceId,
      part_label: 'NEMA-17 stepper',
      org_name: 'Sudbury Robotics Club',
      similarity: 0.91,
    });
  });

  it('skips matching when device is UNLISTED', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: { status: 'UNLISTED', hazard_tier: 'SAFE_LOW_VOLTAGE' },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    fromMock.mockReturnValue({ select });

    const matches = await service.matchAndNotify(deviceId);
    expect(matches).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
    expect(pushSend).not.toHaveBeenCalled();
  });

  it('throws when RPC returns an error', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: 'boom' },
    });

    await expect(service.matchAndNotify(deviceId)).rejects.toThrow('boom');
    expect(pushSend).not.toHaveBeenCalled();
  });
});
