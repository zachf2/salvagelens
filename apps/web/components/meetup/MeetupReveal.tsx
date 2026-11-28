'use client';

import { DeviceMeetupSchema, type DeviceMeetup } from '@salvagelens/shared';
import { useEffect, useState } from 'react';

import { Panel } from '@/components/ui/panel';
import { createClient } from '@/lib/supabase/client';

type MeetupRevealProps = {
  deviceId: string;
  /** Catalog / public may already show a fuzzed pin — this fetches privilege-aware coords. */
  compact?: boolean;
};

export function MeetupReveal({ deviceId, compact = false }: MeetupRevealProps) {
  const [meetup, setMeetup] = useState<DeviceMeetup | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc('get_device_meetup', {
        p_device_id: deviceId,
      });
      if (cancelled) {
        return;
      }
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      const row = Array.isArray(data) ? data[0] : data;
      const parsed = DeviceMeetupSchema.safeParse(row);
      if (!parsed.success) {
        setMeetup(null);
        return;
      }
      setMeetup(parsed.data);
      setError(null);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  if (error) {
    return (
      <Panel className={compact ? 'p-3' : 'p-4'}>
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      </Panel>
    );
  }

  if (!meetup) {
    return (
      <Panel className={compact ? 'p-3' : 'p-4'}>
        <p className="text-sm text-muted">Loading meetup…</p>
      </Panel>
    );
  }

  if (meetup.lat == null || meetup.lng == null) {
    return (
      <Panel className={compact ? 'p-3' : 'p-4'}>
        <h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
          Meetup
        </h3>
        <p className="mt-2 text-sm text-muted">No meetup pin set yet.</p>
      </Panel>
    );
  }

  return (
    <Panel className={compact ? 'space-y-1 p-3' : 'space-y-2 p-4'}>
      <h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        Meetup
      </h3>
      {meetup.exact ? (
        <>
          <p className="text-sm text-foreground">
            Exact pin
            {meetup.label ? ` · ${meetup.label}` : ''}
          </p>
          <p className="text-xs tabular-nums text-muted">
            {meetup.lat.toFixed(5)}, {meetup.lng.toFixed(5)}
          </p>
          <a
            className="inline-block text-sm font-medium text-accent"
            href={`https://www.openstreetmap.org/?mlat=${meetup.lat}&mlon=${meetup.lng}#map=16/${meetup.lat}/${meetup.lng}`}
            target="_blank"
            rel="noreferrer"
          >
            Open in map
          </a>
        </>
      ) : (
        <>
          <p className="text-sm text-foreground">
            Approximate area
            {meetup.hide_until_approved
              ? ' · exact pin unlocks after the owner approves your claim'
              : ''}
          </p>
          <p className="text-xs tabular-nums text-muted">
            Near {meetup.lat.toFixed(2)}, {meetup.lng.toFixed(2)}
          </p>
        </>
      )}
    </Panel>
  );
}
