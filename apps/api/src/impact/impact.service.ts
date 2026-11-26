import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { SupabaseService } from '../supabase/supabase.service';

const ImpactEventSchema = z.object({
  kg_diverted: z.union([z.number(), z.string()]),
  value_saved_usd: z.union([z.number(), z.string()]),
  org_name: z.string().nullable(),
  claim_id: z.string().uuid().nullable(),
});

const ClaimerSchema = z.object({
  claimer_id: z.string().uuid(),
});

export type LeaderboardEntry = {
  key: string;
  kind: 'org' | 'user';
  kg_diverted: number;
  value_saved_usd: number;
};

@Injectable()
export class ImpactService {
  constructor(private readonly supabase: SupabaseService) {}

  async leaderboard(): Promise<{ entries: LeaderboardEntry[] }> {
    const { data, error } = await this.supabase.admin
      .from('impact_events')
      .select('kg_diverted, value_saved_usd, org_name, claim_id');

    if (error) {
      throw new Error(error.message);
    }

    const orgTotals = new Map<string, { kg: number; value: number }>();
    const userTotals = new Map<string, { kg: number; value: number }>();

    const events = (data ?? []).map((row) => ImpactEventSchema.parse(row));

    const claimIds = events
      .map((e) => e.claim_id)
      .filter((id): id is string => id !== null);

    const claimerByClaim = new Map<string, string>();
    if (claimIds.length > 0) {
      const { data: claims, error: claimsErr } = await this.supabase.admin
        .from('claims')
        .select('id, claimer_id')
        .in('id', claimIds);

      if (claimsErr) {
        throw new Error(claimsErr.message);
      }

      for (const row of claims ?? []) {
        const id = z.string().uuid().parse(
          (row as { id: unknown }).id,
        );
        const claimer = ClaimerSchema.parse(row);
        claimerByClaim.set(id, claimer.claimer_id);
      }
    }

    for (const event of events) {
      const kg = Number(event.kg_diverted);
      const value = Number(event.value_saved_usd);

      if (event.org_name !== null && event.org_name.length > 0) {
        const prev = orgTotals.get(event.org_name) ?? { kg: 0, value: 0 };
        orgTotals.set(event.org_name, {
          kg: prev.kg + kg,
          value: prev.value + value,
        });
      }

      if (event.claim_id !== null) {
        const claimerId = claimerByClaim.get(event.claim_id);
        if (claimerId) {
          const prev = userTotals.get(claimerId) ?? { kg: 0, value: 0 };
          userTotals.set(claimerId, {
            kg: prev.kg + kg,
            value: prev.value + value,
          });
        }
      }
    }

    const entries: LeaderboardEntry[] = [
      ...[...orgTotals.entries()].map(([key, totals]) => ({
        key,
        kind: 'org' as const,
        kg_diverted: totals.kg,
        value_saved_usd: totals.value,
      })),
      ...[...userTotals.entries()].map(([key, totals]) => ({
        key,
        kind: 'user' as const,
        kg_diverted: totals.kg,
        value_saved_usd: totals.value,
      })),
    ].sort((a, b) => b.kg_diverted - a.kg_diverted);

    return { entries };
  }
}
