'use client';

import { Button, Chip } from '@heroui/react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { z } from 'zod';

import { ClaimChat } from '@/components/claims/ClaimChat';
import { MeetupReveal } from '@/components/meetup/MeetupReveal';
import { DeviceThumbnail } from '@/components/ui/device-thumbnail';
import { ListState } from '@/components/ui/list-state';
import { Panel } from '@/components/ui/panel';
import { Dialog } from '@/components/ui/dialog';
import { approveClaim, completeClaim, rejectClaim } from '@/lib/api';
import { resolveDeviceImage } from '@/lib/device-images';
import { useOnlineStatus } from '@/lib/network';
import { getAccessToken } from '@/lib/session';
import { createClient } from '@/lib/supabase/client';
import { notifyHandoffComplete } from '@/lib/toasts';
import { useClaimStore } from '@/stores/claim-store';

const ClaimListRowSchema = z.object({
  id: z.string().uuid(),
  device_id: z.string().uuid(),
  claimer_id: z.string().uuid().optional(),
  status: z.enum([
    'PENDING_APPROVAL',
    'ACTIVE',
    'COMPLETED',
    'EXPIRED',
    'CANCELLED',
  ]),
  expires_at: z.string(),
  created_at: z.string(),
  devices: z
    .object({
      brand: z.string(),
      model: z.string(),
      image_url: z.string().nullable().optional(),
      hazard_tier: z.string().optional(),
      status: z.string().optional(),
      donor_id: z.string().uuid().optional(),
    })
    .nullable()
    .optional(),
});

type ClaimListRow = z.infer<typeof ClaimListRowSchema>;

const OPEN_STATUSES = ['PENDING_APPROVAL', 'ACTIVE'] as const;

function statusLabel(status: ClaimListRow['status']): string {
  switch (status) {
    case 'PENDING_APPROVAL':
      return 'Pending approval';
    case 'ACTIVE':
      return 'Approved · handoff';
    case 'COMPLETED':
      return 'Completed';
    case 'EXPIRED':
      return 'Expired';
    case 'CANCELLED':
      return 'Rejected';
    default:
      return status;
  }
}

function parseClaimRows(rawRows: unknown[]): ClaimListRow[] {
  const rows: ClaimListRow[] = [];
  for (const row of rawRows) {
    const parsed = ClaimListRowSchema.safeParse(row);
    if (parsed.success) {
      rows.push(parsed.data);
    }
  }
  return rows;
}

export function MyClaims() {
  const searchParams = useSearchParams();
  const highlightDevice = searchParams.get('device');
  const online = useOnlineStatus();
  const [myRequests, setMyRequests] = useState<ClaimListRow[]>([]);
  const [incoming, setIncoming] = useState<ClaimListRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pinOpen, setPinOpen] = useState(false);
  const [ownerPinOpen, setOwnerPinOpen] = useState(false);
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const setClaim = useClaimStore((s) => s.setClaim);
  const handoffPin = useClaimStore((s) => s.handoffPin);
  const storeClaimId = useClaimStore((s) => s.claimId);

  const load = useCallback(async () => {
    setError(null);
    const supabase = createClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData.session?.user.id;
    if (!uid) {
      setViewerId(null);
      setError('Sign in to see your claims.');
      setLoading(false);
      return;
    }
    setViewerId(uid);

    const withImage =
      'id, device_id, claimer_id, status, expires_at, created_at, devices(brand, model, image_url, hazard_tier, status, donor_id)';
    const withoutImage =
      'id, device_id, claimer_id, status, expires_at, created_at, devices(brand, model, hazard_tier, status, donor_id)';

    async function selectClaims(
      build: (columns: string) => PromiseLike<{
        data: unknown;
        error: { message: string } | null;
      }>,
    ): Promise<{ rows: ClaimListRow[]; error: string | null }> {
      const first = await build(withImage);
      let queryError = first.error;
      let raw: unknown = first.data;

      if (
        queryError &&
        /image_url/i.test(queryError.message) &&
        /does not exist/i.test(queryError.message)
      ) {
        const second = await build(withoutImage);
        queryError = second.error;
        raw = second.data;
      }

      if (queryError) {
        return { rows: [], error: queryError.message };
      }

      const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
      return { rows: parseClaimRows(list), error: null };
    }

    const mine = await selectClaims((columns) =>
      supabase
        .from('claims')
        .select(columns)
        .eq('claimer_id', uid)
        .in('status', [...OPEN_STATUSES])
        .order('created_at', { ascending: false }),
    );

    const ownedDevices = await supabase
      .from('devices')
      .select('id')
      .eq('donor_id', uid)
      .neq('status', 'HANDED_OFF');

    let incomingRows: ClaimListRow[] = [];
    let incomingError: string | null = null;
    const deviceIds = (ownedDevices.data ?? [])
      .map((d) => (typeof d.id === 'string' ? d.id : null))
      .filter((id): id is string => Boolean(id));

    if (ownedDevices.error) {
      incomingError = ownedDevices.error.message;
    } else if (deviceIds.length > 0) {
      const incomingResult = await selectClaims((columns) =>
        supabase
          .from('claims')
          .select(columns)
          .in('device_id', deviceIds)
          .in('status', [...OPEN_STATUSES])
          .order('created_at', { ascending: false }),
      );
      incomingRows = incomingResult.rows.filter((c) => c.claimer_id !== uid);
      incomingError = incomingResult.error;
    }

    if (mine.error || incomingError) {
      setError(mine.error ?? incomingError);
      setLoading(false);
      return;
    }

    setMyRequests(mine.rows);
    setIncoming(incomingRows);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onApprove(claimId: string) {
    setBusyId(claimId);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Sign in required');
      }
      const claim = await approveClaim(token, claimId);
      setClaim(claim.id, claim.handoff_pin);
      setOwnerPinOpen(true);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approve failed');
    } finally {
      setBusyId(null);
    }
  }

  async function onReject(claimId: string) {
    setBusyId(claimId);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Sign in required');
      }
      await rejectClaim(token, claimId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reject failed');
    } finally {
      setBusyId(null);
    }
  }

  async function onComplete() {
    if (!activeClaimId || pin.length !== 4) {
      return;
    }
    setBusyId(activeClaimId);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Sign in required');
      }
      await completeClaim(token, activeClaimId, pin);
      setMyRequests((prev) => prev.filter((c) => c.id !== activeClaimId));
      setPinOpen(false);
      setPin('');
      setActiveClaimId(null);
      notifyHandoffComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Handoff failed');
    } finally {
      setBusyId(null);
    }
  }

  const empty =
    !loading && !error && myRequests.length === 0 && incoming.length === 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Claims
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Request claims need owner approval before handoff. Completed handoffs
          leave this list.
        </p>
      </div>

      <ListState
        online={online}
        error={error}
        loading={loading}
        empty={empty}
        emptyMessage="No open claims. Browse the catalog to request a device, or wait for requests on yours."
      />

      {incoming.length > 0 ? (
        <section className="space-y-3" aria-labelledby="incoming-heading">
          <h2
            id="incoming-heading"
            className="text-lg font-semibold text-foreground"
          >
            Requests on your devices
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {incoming.map((claim) => {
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
                        {statusLabel(claim.status)}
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
                    {claim.status === 'PENDING_APPROVAL' ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          isPending={busyId === claim.id}
                          onPress={() => void onApprove(claim.id)}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          isPending={busyId === claim.id}
                          onPress={() => void onReject(claim.id)}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : claim.status === 'ACTIVE' ? (
                      <>
                        <p className="text-sm text-muted">
                          Approved. Share the handoff PIN with the claimer at
                          pickup
                          {storeClaimId === claim.id && handoffPin
                            ? ` (PIN ${handoffPin})`
                            : ' (shown once when you approve).'}
                        </p>
                        <MeetupReveal deviceId={claim.device_id} compact />
                      </>
                    ) : null}
                    {viewerId &&
                    (claim.status === 'PENDING_APPROVAL' ||
                      claim.status === 'ACTIVE') ? (
                      <ClaimChat claimId={claim.id} viewerId={viewerId} />
                    ) : null}
                  </Panel>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {myRequests.length > 0 ? (
        <section className="space-y-3" aria-labelledby="mine-heading">
          <h2 id="mine-heading" className="text-lg font-semibold text-foreground">
            Your requests
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {myRequests.map((claim) => {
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
                        {statusLabel(claim.status)}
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
                    {claim.status === 'PENDING_APPROVAL' ? (
                      <p className="text-sm text-muted">
                        Waiting for the owner to approve or reject. Exact meetup
                        stays hidden until then if the owner opted in.
                      </p>
                    ) : (
                      <>
                        <p className="text-sm text-muted">
                          Approved. Enter the PIN the owner shares at pickup.
                        </p>
                        <MeetupReveal deviceId={claim.device_id} compact />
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
                      </>
                    )}
                    {viewerId &&
                    (claim.status === 'PENDING_APPROVAL' ||
                      claim.status === 'ACTIVE') ? (
                      <ClaimChat claimId={claim.id} viewerId={viewerId} />
                    ) : null}
                  </Panel>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <Dialog
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        title="Enter handoff PIN"
      >
        <p className="text-sm text-muted">
          Enter the 4-digit PIN shared by the owner at pickup.
        </p>
        <input
          className="mt-4 w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-3 text-center text-2xl tracking-[0.2em] text-foreground sm:tracking-[0.35em]"
          inputMode="numeric"
          maxLength={4}
          value={pin}
          onChange={(event) =>
            setPin(event.target.value.replace(/\D/g, '').slice(0, 4))
          }
          aria-label="Handoff PIN"
        />
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            className="min-h-11 w-full sm:w-auto"
            onPress={() => setPinOpen(false)}
          >
            Cancel
          </Button>
          <Button
            className="min-h-11 w-full sm:w-auto"
            isPending={busyId === activeClaimId}
            isDisabled={pin.length !== 4}
            onPress={() => void onComplete()}
          >
            Confirm
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={ownerPinOpen && Boolean(handoffPin)}
        onClose={() => setOwnerPinOpen(false)}
        title="Handoff PIN"
        animateClassName="anim-claim-reveal"
      >
        <p className="text-sm text-muted">
          Share this one-time PIN with the claimer at pickup. It will not be
          shown again after you leave this session.
        </p>
        <p
          className="anim-pin-pop mt-6 text-center text-3xl font-semibold tracking-[0.2em] text-foreground sm:text-4xl sm:tracking-[0.35em]"
          aria-live="polite"
        >
          {handoffPin}
        </p>
        <div className="mt-6 flex justify-end">
          <Button
            className="min-h-11 w-full sm:w-auto"
            onPress={() => setOwnerPinOpen(false)}
          >
            Keep PIN
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
