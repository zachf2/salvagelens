'use client';

import { ArrowLeftIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import { Button, Chip } from '@heroui/react';
import type {
  DevicePublishRequest,
  SalvageablePart,
} from '@salvagelens/shared';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { ClaimButton } from '@/components/claims/ClaimButton';
import { MeetupReveal } from '@/components/meetup/MeetupReveal';
import { HazardLockoutBanner } from '@/components/scan/HazardLockoutBanner';
import { TrustPanel } from '@/components/trust/TrustPanel';
import { DeviceThumbnail } from '@/components/ui/device-thumbnail';
import { HazardChip } from '@/components/ui/hazard-chip';
import { Panel } from '@/components/ui/panel';
import { publishDevice } from '@/lib/api';
import { resolveDeviceImage } from '@/lib/device-images';
import { deviceTitle } from '@/lib/devices';
import { getAccessToken } from '@/lib/session';
import { createClient } from '@/lib/supabase/client';
import { useDeviceScan } from '@/lib/use-device-scan';

const MeetupPinPicker = dynamic(
  () =>
    import('@/components/meetup/MeetupPinPicker').then(
      (mod) => mod.MeetupPinPicker,
    ),
  { ssr: false },
);

export default function DeviceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const deviceId = params.id;
  const { device, scan, error, loading, fromScanHandoff } =
    useDeviceScan(deviceId);
  const [lockoutOpen, setLockoutOpen] = useState(true);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [viewerReady, setViewerReady] = useState(false);
  const [routeBusy, setRouteBusy] = useState(false);
  const [publishBusy, setPublishBusy] = useState(false);
  const [unlistBusy, setUnlistBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [listedLocally, setListedLocally] = useState(false);
  const [unlistedLocally, setUnlistedLocally] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      setViewerId(data.session?.user.id ?? null);
      setViewerReady(true);
    });
  }, []);

  const isOwner = Boolean(
    (device?.donor_id && viewerId && device.donor_id === viewerId) ||
      (fromScanHandoff && viewerId),
  );
  const status = unlistedLocally
    ? 'UNLISTED'
    : listedLocally && device?.status === 'UNLISTED'
      ? 'AVAILABLE'
      : device?.status;
  const backHref =
    device?.hazard_tier === 'HIGH_VOLTAGE_LOCKOUT' || status === 'UNLISTED'
      ? '/inventory'
      : '/catalog';
  const backLabel =
    device?.hazard_tier === 'HIGH_VOLTAGE_LOCKOUT' || status === 'UNLISTED'
      ? 'Back to inventory'
      : 'Back to catalog';

  const backButton = (
    <Button
      variant="ghost"
      className="-ml-3 w-auto"
      onPress={() => router.push(backHref)}
    >
      <ArrowLeftIcon aria-hidden />
      {backLabel}
    </Button>
  );

  if (error) {
    return (
      <section className="space-y-4">
        {backButton}
        <Panel className="p-5 text-sm text-danger" role="alert">
          {error}
        </Panel>
      </section>
    );
  }

  if (loading || !device || !scan) {
    return (
      <section className="space-y-4">
        {backButton}
        <Panel className="p-5 text-sm text-muted">Loading device…</Panel>
      </section>
    );
  }

  const isLockout = scan.hazard_tier === 'HIGH_VOLTAGE_LOCKOUT';
  const isUnlisted = status === 'UNLISTED';
  const isAvailable = status === 'AVAILABLE';

  async function routeToDepot(id: string) {
    setRouteBusy(true);
    setActionError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('route_device_to_depot', {
      p_device_id: id,
    });
    setRouteBusy(false);
    if (rpcError) {
      setActionError(rpcError.message);
      return;
    }
    router.push(`/depots?from=lockout&device=${encodeURIComponent(id)}`);
  }

  async function onUnlist(id: string) {
    setUnlistBusy(true);
    setActionError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('unlist_device', {
      p_device_id: id,
    });
    setUnlistBusy(false);
    if (rpcError) {
      setActionError(rpcError.message);
      return;
    }
    setListedLocally(false);
    setUnlistedLocally(true);
  }

  async function onPublish(id: string, body: DevicePublishRequest) {
    setPublishBusy(true);
    setActionError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Sign in required');
      }
      await publishDevice(token, id, body);
      setUnlistedLocally(false);
      setListedLocally(true);
      setPinOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Publish failed');
    } finally {
      setPublishBusy(false);
    }
  }

  return (
    <section className="space-y-5">
      {isLockout && lockoutOpen ? (
        <HazardLockoutBanner
          brand={scan.brand}
          model={scan.model}
          deviceId={device.id}
          onAcknowledge={() => setLockoutOpen(false)}
        />
      ) : null}

      {backButton}

      <DeviceThumbnail
        src={resolveDeviceImage(device)}
        alt={deviceTitle(device)}
        size="lg"
      />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <HazardChip tier={scan.hazard_tier} />
          <Chip size="sm" variant="secondary">
            {isUnlisted ? 'In inventory' : status}
          </Chip>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight break-words text-foreground sm:text-3xl">
          {scan.brand} {scan.model}
        </h1>
        <p className="text-sm text-muted">
          Owner: <span className="font-medium text-foreground">{device.owner_name}</span>
          {device.owner_role ? ` · ${device.owner_role}` : ''}
        </p>
      </div>

      <TrustPanel
        ownerName={device.owner_name}
        ownerRole={device.owner_role}
        scannedAt={device.created_at}
        hazardTier={scan.hazard_tier}
        deviceId={device.id}
        canReport={!isOwner}
        reportReady={viewerReady}
      />

      {!isUnlisted && viewerReady ? (
        <MeetupReveal deviceId={device.id} />
      ) : null}

      <section className="space-y-3" aria-labelledby="key-figures">
        <h2 id="key-figures" className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
          Key figures
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <Panel className="p-4">
            <p className="text-xs text-muted">Weight</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
              {scan.estimated_weight_kg.toFixed(1)}
              <span className="ml-1 text-sm font-medium text-muted">kg</span>
            </p>
          </Panel>
          <Panel className="p-4">
            <p className="text-xs text-muted">Estimated value</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
              ${scan.estimated_total_value_usd.toFixed(2)}
            </p>
          </Panel>
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="salvageable-parts">
        <h2
          id="salvageable-parts"
          className="text-sm font-semibold uppercase tracking-[0.12em] text-muted"
        >
          Salvageable parts
        </h2>
        {scan.salvageable_parts.length === 0 ? (
          <p className="text-sm text-muted">No DIY-safe parts listed.</p>
        ) : (
          <ul className="space-y-3">
            {scan.salvageable_parts.map((part: SalvageablePart) => (
              <li
                key={`${part.kind}-${part.label}`}
                className="grid grid-cols-[minmax(0,1fr)_minmax(8.5rem,11rem)] items-stretch gap-3"
              >
                <Panel className="flex min-w-0 items-center gap-3 p-4">
                  <Chip size="sm" variant="secondary" className="shrink-0">
                    {part.kind}
                  </Chip>
                  <p className="min-w-0 text-sm font-medium text-foreground">{part.label}</p>
                </Panel>
                <Panel className="p-4">
                  <p className="text-xs text-muted">Estimated value</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
                    ${part.estimated_value_usd.toFixed(2)}
                  </p>
                </Panel>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isLockout ? (
        <Panel className="space-y-3 p-5">
          <HazardChip tier={scan.hazard_tier} />
          <p className="text-sm text-muted">
            Teardown steps are withheld for this device. Use depot routing instead.
          </p>
        </Panel>
      ) : scan.teardown_steps.length === 0 ? (
        <p className="text-sm text-muted">No teardown steps returned.</p>
      ) : (
        <Panel className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
              Teardown steps
            </h2>
            <p className="mt-2 text-sm text-muted">
              {scan.teardown_steps.length}{' '}
              {scan.teardown_steps.length === 1 ? 'step' : 'steps'}
            </p>
          </div>
          <Link
            href={`/devices/${device.id}/steps`}
            className="inline-flex items-center gap-2 text-sm font-medium text-accent"
          >
            View steps
            <ArrowRightIcon className="h-4 w-4" aria-hidden />
          </Link>
        </Panel>
      )}

      {isLockout || isUnlisted || (isAvailable && viewerReady) ? (
        <Panel className="flex flex-wrap items-center gap-3 p-5">
          {isLockout ? (
            isOwner ? (
              <Button isPending={routeBusy} onPress={() => void routeToDepot(device.id)}>
                Route to depot
              </Button>
            ) : (
              <p className="text-sm text-muted">
                Only the owner can route this lockout to a depot.
              </p>
            )
          ) : isUnlisted && isOwner ? (
            <>
              <Button isPending={publishBusy} onPress={() => setPinOpen(true)}>
                List in catalog
              </Button>
              <p className="text-sm text-muted">
                Set a meetup pin to list this device in the catalog.
              </p>
            </>
          ) : isAvailable && !isOwner ? (
            <ClaimButton deviceId={device.id} donorId={device.donor_id} />
          ) : isAvailable && isOwner ? (
            <>
              <Button isPending={unlistBusy} onPress={() => void onUnlist(device.id)}>
                Unlist
              </Button>
              <p className="text-sm text-muted">
                Listed in the catalog. Unlist to return it to your inventory.
                Claim requests appear under Claims.
              </p>
            </>
          ) : isUnlisted && !isOwner ? (
            <p className="text-sm text-muted">
              This device is not listed in the public catalog.
            </p>
          ) : null}
          {actionError ? (
            <p className="w-full text-sm text-danger" role="alert">
              {actionError}
            </p>
          ) : null}
        </Panel>
      ) : null}

      <MeetupPinPicker
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        busy={publishBusy}
        initial={device.latLng}
        onConfirm={(value) => {
          void onPublish(device.id, value);
        }}
      />
    </section>
  );
}
