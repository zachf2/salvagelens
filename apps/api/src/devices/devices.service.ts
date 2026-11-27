import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { z } from 'zod';

import type { AuthUser } from '../auth/auth-user';
import { MatchingService } from '../matching/matching.service';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly matching: MatchingService,
  ) {}

  async publish(
    user: AuthUser,
    deviceId: string,
  ): Promise<{ ok: true; device_id: string }> {
    const client = this.supabase.asUser(user.accessToken);
    const { error } = await client.rpc('publish_device', {
      p_device_id: deviceId,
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
}
