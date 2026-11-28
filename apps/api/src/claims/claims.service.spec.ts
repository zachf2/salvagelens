import { HttpException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ClaimsService } from './claims.service';
import type { PushService } from '../push/push.service';
import type { SupabaseService } from '../supabase/supabase.service';
import type { AuthUser } from '../auth/auth-user';

describe('ClaimsService', () => {
  const user: AuthUser = {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    accessToken: 'test-jwt',
  };
  const claimId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const deviceId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  const pin = '1234';

  let fromMock: ReturnType<typeof vi.fn>;
  let service: ClaimsService;

  beforeEach(async () => {
    fromMock = vi.fn();
    const supabase = {
      admin: { from: fromMock },
      asUser: vi.fn(),
    } as unknown as SupabaseService;
    const push = {
      sendNotification: vi.fn().mockResolvedValue(undefined),
      send: vi.fn().mockResolvedValue(undefined),
    } as unknown as PushService;
    service = new ClaimsService(supabase, push);
  });

  it('verifyPin accepts bcrypt hash used for handoff_pin_hash', async () => {
    const hash = await bcrypt.hash(pin, 10);
    await expect(service.verifyPin(pin, hash)).resolves.toBe(true);
    await expect(service.verifyPin('9999', hash)).resolves.toBe(false);
  });

  it('expireActiveClaims marks claims EXPIRED and devices AVAILABLE', async () => {
    const claimsUpdateEqStatus = vi.fn().mockResolvedValue({ error: null });
    const claimsUpdateEqId = vi.fn().mockReturnValue({
      eq: claimsUpdateEqStatus,
    });
    const claimsUpdate = vi.fn().mockReturnValue({ eq: claimsUpdateEqId });

    const devicesUpdateEqStatus = vi.fn().mockResolvedValue({ error: null });
    const devicesUpdateEqId = vi.fn().mockReturnValue({
      eq: devicesUpdateEqStatus,
    });
    const devicesUpdate = vi.fn().mockReturnValue({ eq: devicesUpdateEqId });

    const selectLt = vi.fn().mockResolvedValue({
      data: [{ id: claimId, device_id: deviceId, status: 'ACTIVE' }],
      error: null,
    });
    const selectIn = vi.fn().mockReturnValue({ lt: selectLt });
    const select = vi.fn().mockReturnValue({ in: selectIn });

    fromMock.mockImplementation((table: string) => {
      if (table === 'claims') {
        return { select, update: claimsUpdate };
      }
      if (table === 'devices') {
        return { update: devicesUpdate };
      }
      throw new Error(`unexpected table ${table}`);
    });

    const result = await service.expireActiveClaims();
    expect(result.released).toBe(1);
    expect(claimsUpdate).toHaveBeenCalledWith({ status: 'EXPIRED' });
    expect(devicesUpdate).toHaveBeenCalledWith({ status: 'AVAILABLE' });
  });

  it('complete rejects invalid PIN and rate-limits after 5 failures', async () => {
    const hash = await bcrypt.hash(pin, 10);

    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: claimId,
        device_id: deviceId,
        claimer_id: user.id,
        handoff_pin_hash: hash,
        status: 'ACTIVE',
        expires_at: new Date(Date.now() + 60_000).toISOString(),
        created_at: new Date().toISOString(),
      },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    fromMock.mockReturnValue({ select });

    for (let i = 0; i < 5; i += 1) {
      await expect(
        service.complete(user, claimId, { pin: '0000' }),
      ).rejects.toBeInstanceOf(HttpException);
    }

    await expect(
      service.complete(user, claimId, { pin: '0000' }),
    ).rejects.toMatchObject({ status: 429 });
  });
});
