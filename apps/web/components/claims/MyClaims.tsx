'use client';

import { Button, Chip } from '@heroui/react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { z } from 'zod';

import { DeviceThumbnail } from '@/components/ui/device-thumbnail';
import { ListState } from '@/components/ui/list-state';
import { Panel } from '@/components/ui/panel';
import { Dialog } from '@/components/ui/dialog';
import { completeClaim } from '@/lib/api';
import { resolveDeviceImage } from '@/lib/device-images';
import { useOnlineStatus } from '@/lib/network';
import { getAccessToken } from '@/lib/session';
import { createClient } from '@/lib/supabase/client';

const ClaimListRowSchema = z.object({
  id: z.string().uuid(),
  device_id: z.string().uuid(),
  status: z.enum(['ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELLED']),
  expires_at: z.string(),
  created_at: z.string(),
  devices: z
    .object({
      brand: z.string(),
      model: z.string(),
      image_url: z.string().nullable().optional(),
      hazard_tier: z.string().optional(),
      status: z.string().optional(),
    })
    .nullable()
    .optional(),
});

type ClaimListRow = z.infer<typeof ClaimListRowSchema>;

export function MyClaims() {
  const searchParams = useSearchParams();
  const highlightDevice = searchParams.get('device');
  const online = useOnlineStatus();
  const [claims, setClaims] = useState<ClaimListRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pinOpen, setPinOpen] = useState(false);
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setError(null);
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user.id;
      if (!uid) {
        if (!cancelled) {
          setError('Sign in to see your claims.');
          setLoading(false);
        }
        return;
      }

      const withImage =
        'id, device_id, status, expires_at, created_at, devices(brand, model, image_url, hazard_tier, status)';
      const withoutImage =
        'id, device_id, status, expires_at, created_at, devices(brand, model, hazard_tier, status)';

      const first = await supabase
        .from('claims')
        .select(withImage)
        .eq('claimer_id', uid)
        .in('status', ['ACTIVE'])
        .order('created_at', { ascending: false });

      let rawRows: unknown[] = [];
      let queryError = first.error;

      if (
        queryError &&
        /image_url/i.test(queryError.message) &&
        /does not exist/i.test(queryError.message)
      ) {
        const second = await supabase
          .from('claims')
          .select(withoutImage)
          .eq('claimer_id', uid)
          .in('status', ['ACTIVE'])
          .order('created_at', { ascending: false });
        queryError = second.error;
        rawRows = (second.data as unknown[] | null) ?? [];
      } else {
        rawRows = (first.data as unknown[] | null) ?? [];
      }

      if (cancelled) {
        return;
      }
      if (queryError) {
        setError(queryError.message);
        setLoading(false);
        return;
      }

      const rows: ClaimListRow[] = [];
      for (const row of rawRows) {
        const parsed = ClaimListRowSchema.safeParse(row);
        if (parsed.success) {
          rows.push(parsed.data);
        }
      }
      setClaims(rows);
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onComplete() {
    if (!activeClaimId || pin.length !== 4) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Sign in required');
      }
      await completeClaim(token, activeClaimId, pin);
      setClaims((prev) => prev.filter((c) => c.id !== activeClaimId));
      setPinOpen(false);
      setPin('');
      setActiveClaimId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Handoff failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          My claims
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Active claims you hold. Completed handoffs leave this list.
        </p>
      </div>

      <ListState
        online={online}
        error={error}
        loading={loading}
        empty={!loading && !error && claims.length === 0}
        emptyMessage="No active claims. Browse the catalog to claim a device."
      />

      <ul className="grid gap-4 sm:grid-cols-2">
        {claims.map((claim) => {
          const title = claim.devices
            ? `${claim.devices.brand} ${claim.devices.model}`
            : 'Device';
          const highlighted = highlightDevice === claim.device_id;
          return (
            <li key={claim.id}>
              <Panel
                className={
                  highlighted
                    ? 'flex flex-col gap-3 p-4 ring-2 ring-accent'
                    : 'flex flex-col gap-3 p-4'
                }
              >
                <DeviceThumbnail
                  src={resolveDeviceImage({
                    id: claim.device_id,
                    brand: claim.devices?.brand,
                    model: claim.devices?.model,
                    image_url: claim.devices?.image_url,
                  })}
                  alt={title}
                  size="md"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Chip size="sm" variant="secondary">
                    {claim.status}
                  </Chip>
                  <span className="text-xs text-muted">
                    Expires {new Date(claim.expires_at).toLocaleString()}
                  </span>
                </div>
                <Link
                  href={`/devices/${claim.device_id}`}
                  className="text-lg font-semibold text-foreground"
                >
                  {title}
                </Link>
                <Button
                  size="sm"
                  className="self-start"
                  onPress={() => {
                    setActiveClaimId(claim.id);
                    setPin('');
                    setPinOpen(true);
                  }}
                >
                  Complete handoff
                </Button>
              </Panel>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        title="Enter handoff PIN"
      >
        <p className="text-sm text-muted">
          Enter the 4-digit PIN shared with the donor at pickup.
        </p>
        <input
          className="mt-4 w-full rounded-lg border border-border bg-surface px-3 py-2 text-center text-2xl tracking-[0.35em] text-foreground"
          inputMode="numeric"
          maxLength={4}
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
          aria-label="Handoff PIN"
        />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onPress={() => setPinOpen(false)}>
            Cancel
          </Button>
          <Button
            isPending={busy}
            isDisabled={pin.length !== 4}
            onPress={() => void onComplete()}
          >
            Confirm
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
