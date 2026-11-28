'use client';

import { useEffect, useRef } from 'react';
import { z } from 'zod';

import { isAppVisible } from '@/lib/presence';
import {
  notifyClaimApproved,
  notifyClaimChatMessage,
  notifyClaimOnYours,
  notifyClaimRejected,
  notifyHandoffComplete,
} from '@/lib/toasts';
import { createClient } from '@/lib/supabase/client';

const ClaimMessageInsertSchema = z.object({
  id: z.string().uuid(),
  claim_id: z.string().uuid(),
  sender_id: z.string().uuid(),
  body: z.string(),
});

const ClaimRowSchema = z.object({
  id: z.string().uuid(),
  device_id: z.string().uuid(),
  claimer_id: z.string().uuid(),
  status: z.enum([
    'PENDING_APPROVAL',
    'ACTIVE',
    'COMPLETED',
    'EXPIRED',
    'CANCELLED',
  ]),
});

/**
 * Supabase Realtime → HeroUI toasts while the tab is visible.
 * When hidden/away, Nest Web Push covers the same events (presence-gated).
 * Dedupes by event id.
 */
export function InAppEventToasts() {
  const seenRef = useRef(new Set<string>());

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let generation = 0;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    function remember(key: string): boolean {
      if (seenRef.current.has(key)) {
        return false;
      }
      seenRef.current.add(key);
      if (seenRef.current.size > 200) {
        const first = seenRef.current.values().next().value;
        if (typeof first === 'string') {
          seenRef.current.delete(first);
        }
      }
      return true;
    }

    /** Skip toast when away — Web Push handles that path. */
    function toastIfVisible(run: () => void): void {
      if (!isAppVisible()) {
        return;
      }
      run();
    }

    async function setup() {
      const gen = ++generation;
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user.id;
      if (!uid || cancelled || gen !== generation) {
        return;
      }

      const previous = channel;
      channel = null;
      if (previous) {
        await supabase.removeChannel(previous);
      }
      const stale = supabase
        .getChannels()
        .filter((ch) =>
          ch.topic.startsWith(`realtime:in-app-toasts-${uid}`),
        );
      if (stale.length > 0) {
        await Promise.all(stale.map((ch) => supabase.removeChannel(ch)));
      }
      if (cancelled || gen !== generation) {
        return;
      }

      // The browser client reuses a channel by topic. A second setup (auth
      // event, Strict Mode, or refresh) must not call `.on()` on one that
      // already subscribed.
      const next = supabase
        .channel(`in-app-toasts-${uid}-${gen}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'claim_messages',
          },
          (payload) => {
            const parsed = ClaimMessageInsertSchema.safeParse(payload.new);
            if (!parsed.success) {
              return;
            }
            const row = parsed.data;
            if (row.sender_id === uid) {
              return;
            }
            if (!remember(`msg:${row.id}`)) {
              return;
            }
            void (async () => {
              const { data: claim } = await supabase
                .from('claims')
                .select('device_id')
                .eq('id', row.claim_id)
                .maybeSingle();
              toastIfVisible(() =>
                notifyClaimChatMessage({
                  preview: row.body,
                  claimId: row.claim_id,
                  deviceId:
                    typeof claim?.device_id === 'string'
                      ? claim.device_id
                      : undefined,
                }),
              );
            })();
          },
        )
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'claims',
          },
          (payload) => {
            const parsed = ClaimRowSchema.safeParse(payload.new);
            if (!parsed.success) {
              return;
            }
            const row = parsed.data;
            if (row.claimer_id === uid || row.status !== 'PENDING_APPROVAL') {
              return;
            }
            if (!remember(`claim-insert:${row.id}`)) {
              return;
            }
            void (async () => {
              const { data: device } = await supabase
                .from('devices')
                .select('brand, model, donor_id')
                .eq('id', row.device_id)
                .maybeSingle();
              if (device?.donor_id !== uid) {
                return;
              }
              const label =
                `${device.brand ?? 'Device'} ${device.model ?? ''}`.trim();
              toastIfVisible(() =>
                notifyClaimOnYours({ label, deviceId: row.device_id }),
              );
            })();
          },
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'claims',
          },
          (payload) => {
            const next = ClaimRowSchema.safeParse(payload.new);
            const prev = ClaimRowSchema.safeParse(payload.old);
            if (!next.success) {
              return;
            }
            const row = next.data;
            const prevStatus = prev.success ? prev.data.status : null;

            if (
              row.claimer_id === uid &&
              prevStatus === 'PENDING_APPROVAL' &&
              row.status === 'ACTIVE'
            ) {
              if (remember(`claim-approved:${row.id}`)) {
                toastIfVisible(() =>
                  notifyClaimApproved({ deviceId: row.device_id }),
                );
              }
              return;
            }

            if (
              row.claimer_id === uid &&
              prevStatus === 'PENDING_APPROVAL' &&
              row.status === 'CANCELLED'
            ) {
              if (remember(`claim-rejected:${row.id}`)) {
                toastIfVisible(() =>
                  notifyClaimRejected({ deviceId: row.device_id }),
                );
              }
              return;
            }

            if (
              prevStatus === 'ACTIVE' &&
              row.status === 'COMPLETED' &&
              row.claimer_id !== uid
            ) {
              // Owner (or other non-claimer participant) — handoff done by claimer.
              if (remember(`claim-complete:${row.id}`)) {
                void (async () => {
                  const { data: device } = await supabase
                    .from('devices')
                    .select('donor_id')
                    .eq('id', row.device_id)
                    .maybeSingle();
                  if (device?.donor_id === uid) {
                    toastIfVisible(() => notifyHandoffComplete());
                  }
                })();
              }
            }
          },
        )
        .subscribe();

      if (cancelled || gen !== generation) {
        await supabase.removeChannel(next);
        return;
      }
      channel = next;
    }

    void setup();

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      // setup() already ran once; skip the duplicate initial session event.
      if (event === 'INITIAL_SESSION') {
        return;
      }
      void setup();
    });

    return () => {
      cancelled = true;
      generation += 1;
      authListener.subscription.unsubscribe();
      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    };
  }, []);

  return null;
}
