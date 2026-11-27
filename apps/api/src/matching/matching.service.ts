import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

import { PushService } from '../push/push.service';
import { SupabaseService } from '../supabase/supabase.service';

const MatchRowSchema = z.object({
  wishlist_id: z.string().uuid(),
  org_name: z.string(),
  similarity: z.number(),
  part_label: z.string(),
  owner_id: z.string().uuid(),
});

export type WishlistMatch = z.infer<typeof MatchRowSchema>;

@Injectable()
export class MatchingService {
  private readonly logger = new Logger(MatchingService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly pushService: PushService,
  ) {}

  async matchAndNotify(deviceId: string): Promise<WishlistMatch[]> {
    const { data: device, error: deviceErr } = await this.supabase.admin
      .from('devices')
      .select('status, hazard_tier')
      .eq('id', deviceId)
      .maybeSingle();

    if (deviceErr) {
      this.logger.error(`device lookup failed: ${deviceErr.message}`);
      throw new Error(deviceErr.message);
    }

    if (
      !device ||
      device.status !== 'AVAILABLE' ||
      device.hazard_tier === 'HIGH_VOLTAGE_LOCKOUT'
    ) {
      this.logger.log(
        `Skipping wishlist match for ${deviceId} (not catalog-listed)`,
      );
      return [];
    }

    const { data, error } = await this.supabase.admin.rpc(
      'match_device_to_wishlists',
      { p_device_id: deviceId },
    );

    if (error) {
      this.logger.error(`match_device_to_wishlists failed: ${error.message}`);
      throw new Error(error.message);
    }

    const rows: WishlistMatch[] = [];
    if (Array.isArray(data)) {
      for (const item of data) {
        const parsed = MatchRowSchema.safeParse(item);
        if (parsed.success) {
          rows.push(parsed.data);
        } else {
          this.logger.warn('Skipping malformed match row');
        }
      }
    }

    for (const match of rows) {
      await this.pushService.send(match.owner_id, {
        device_id: deviceId,
        part_label: match.part_label,
        org_name: match.org_name,
        similarity: match.similarity,
      });
    }

    return rows;
  }
}
