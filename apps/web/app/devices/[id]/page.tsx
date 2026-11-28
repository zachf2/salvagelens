'use client';

import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { Button, Chip } from '@heroui/react';
import type { DevicePublishRequest, DeviceScan } from '@salvagelens/shared';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { ClaimButton } from '@/components/claims/ClaimButton';
import { DeviceDetails } from '@/components/devices/device-details';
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
import { useScannerStore } from '@/stores/scanner-store';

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
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [listedLocally, setListedLocally] = useState(false);
  const [unlistedLocally, setUnlistedLocally] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [savedScan, setSavedScan] = useState<DeviceScan | null>(null);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      setViewerId(data.session?.user.id ?? null);
      setViewerReady(true);
    });
  }, []);

  useEffect(() => {
    setSavedScan(null);
    setConfirmDelete(false);
  }, [deviceId]);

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

  const loadedDevice = device;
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

  async function onDelete(id: string) {
    setDeleteBusy(true);
    setActionError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('withdraw_device', {
      p_device_id: id,
    });
    setDeleteBusy(false);
    if (rpcError) {
      setActionError(rpcError.message);
      return;
    }
    router.push('/inventory');
  }

  function onContentSaved(next: DeviceScan) {
    const last = useScannerStore.getState().lastResult;
    if (last?.device_id === loadedDevice.id) {
      useScannerStore.getState().setLastResult({
        ...last,
        ...next,
        device_id: loadedDevice.id,
      });
    }
    setSavedScan(next);
  }

  const viewScan = savedScan ?? scan;
  const canDelete = isOwner && (isUnlisted || isAvailable);

  return (
    <section className="space-y-5">
      {isLockout && lockoutOpen ? (
        <HazardLockoutBanner
          brand={viewScan.brand}
          model={viewScan.model}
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
          <HazardChip tier={viewScan.hazard_tier} />
          <Chip size="sm" variant="secondary">
            {isUnlisted ? 'In inventory' : status}
          </Chip>
        </div>
        <p className="text-sm text-muted">
          Owner: <span className="font-medium text-foreground">{device.owner_name}</span>
          {device.owner_role ? ` · ${device.owner_role}` : ''}
        </p>
      </div>

      <DeviceDetails
        deviceId={device.id}
        scan={viewScan}
        isOwner={isOwner}
        onSaved={onContentSaved}
      />

      <TrustPanel
        ownerName={device.owner_name}
        ownerRole={device.owner_role}
        scannedAt={device.created_at}
        hazardTier={viewScan.hazard_tier}
        deviceId={device.id}
        canReport={!isOwner}
        reportReady={viewerReady}
      />

      {!isUnlisted && viewerReady ? (
        <MeetupReveal deviceId={device.id} />
      ) : null}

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
          {canDelete && confirmDelete ? (
            <>
              <p className="w-full text-sm text-foreground">
                Delete this device? This cannot be undone.
              </p>
              <Button
                variant="danger"
                isPending={deleteBusy}
                onPress={() => void onDelete(device.id)}
              >
                Delete
              </Button>
              <Button
                variant="ghost"
                isDisabled={deleteBusy}
                onPress={() => setConfirmDelete(false)}
              >
                Cancel
              </Button>
            </>
          ) : canDelete ? (
            <Button variant="secondary" onPress={() => setConfirmDelete(true)}>
              Delete
            </Button>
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
