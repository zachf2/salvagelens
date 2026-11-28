'use client';

import { Button, Chip } from '@heroui/react';
import type { DevicePublishRequest } from '@salvagelens/shared';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { DeviceThumbnail } from '@/components/ui/device-thumbnail';
import { HazardChip } from '@/components/ui/hazard-chip';
import { ListState } from '@/components/ui/list-state';
import { Panel } from '@/components/ui/panel';
import { publishDevice } from '@/lib/api';
import { resolveDeviceImage } from '@/lib/device-images';
import {
  DEVICE_SELECT_LIST,
  DEVICE_SELECT_LIST_NO_IMAGE,
  DEVICE_SELECT_LIST_NO_MEETUP,
  deviceTitle,
  loadDeviceRows,
  type DeviceRow,
} from '@/lib/devices';
import { HAZARD_LABEL } from '@/lib/hazard';
import { useOnlineStatus } from '@/lib/network';
import { getAccessToken } from '@/lib/session';
import { createClient } from '@/lib/supabase/client';
import {
  notifyDeviceListed,
  notifyDeviceUnlisted,
  notifyDropoffComplete,
} from '@/lib/toasts';

const MeetupPinPicker = dynamic(
  () =>
    import('@/components/meetup/MeetupPinPicker').then(
      (mod) => mod.MeetupPinPicker,
    ),
  { ssr: false },
);

function pieceDescription(device: DeviceRow): string {
  const status = device.status
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^\w/, (letter) => letter.toUpperCase());
  return `${status} · ${HAZARD_LABEL[device.hazard_tier]} · Owner: ${device.owner_name}`;
}

export function MyInventory() {
  const searchParams = useSearchParams();
  const highlightId = searchParams.get('device');
  const online = useOnlineStatus();
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [publishTarget, setPublishTarget] = useState<DeviceRow | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    async function load() {
      setError(null);
      const { data: sessionData } = await supabase.auth.getSession();
      const uid = sessionData.session?.user.id ?? null;
      if (cancelled) {
        return;
      }
      setUserId(uid);
      if (!uid) {
        setDevices([]);
        setLoading(false);
        setError('Sign in to see your inventory.');
        return;
      }

      const { rows, error: queryError } = await loadDeviceRows(
        (columns) =>
          supabase
            .from('devices')
            .select(columns)
            .eq('donor_id', uid)
            .neq('status', 'HANDED_OFF')
            .order('created_at', { ascending: false }),
        DEVICE_SELECT_LIST,
        DEVICE_SELECT_LIST_NO_IMAGE,
        DEVICE_SELECT_LIST_NO_MEETUP,
      );

      if (cancelled) {
        return;
      }
      if (queryError) {
        setError(queryError);
        setLoading(false);
        return;
      }
      setDevices(rows);
      setLoading(false);
    }

    void load();

    const channel = supabase
      .channel('devices-inventory')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'devices' },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, []);

  async function withdraw(deviceId: string) {
    setBusyId(deviceId);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('withdraw_device', {
      p_device_id: deviceId,
    });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setDevices((prev) => prev.filter((d) => d.id !== deviceId));
  }

  async function unlist(deviceId: string) {
    setBusyId(deviceId);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('unlist_device', {
      p_device_id: deviceId,
    });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setDevices((prev) =>
      prev.map((d) =>
        d.id === deviceId ? { ...d, status: 'UNLISTED' as const } : d,
      ),
    );
    notifyDeviceUnlisted();
  }

  async function publish(deviceId: string, body: DevicePublishRequest) {
    setBusyId(deviceId);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Sign in required');
      }
      await publishDevice(token, deviceId, body);
      setDevices((prev) =>
        prev.map((d) =>
          d.id === deviceId
            ? {
                ...d,
                status: 'AVAILABLE' as const,
                meetup_label: body.label ?? null,
                hide_meetup_until_approved: body.hide_until_approved,
              }
            : d,
        ),
      );
      setPublishTarget(null);
      notifyDeviceListed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publish failed');
    } finally {
      setBusyId(null);
    }
  }

  async function completeDropoff(deviceId: string) {
    setBusyId(deviceId);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('complete_depot_dropoff', {
      p_device_id: deviceId,
    });
    setBusyId(null);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    setDevices((prev) => prev.filter((d) => d.id !== deviceId));
    notifyDropoffComplete();
  }

  const lockouts = devices.filter((d) => d.hazard_tier === 'HIGH_VOLTAGE_LOCKOUT');
  const others = devices.filter((d) => d.hazard_tier !== 'HIGH_VOLTAGE_LOCKOUT');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          My devices
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Scans stay in your inventory until you list them in the catalog. Listing
          needs a meetup pin. Lockouts never appear in the public catalog — route
          them to certified depots.
        </p>
      </div>

      <ListState
        online={online}
        error={error}
        loading={loading}
        empty={!loading && !error && devices.length === 0 && Boolean(userId)}
        emptyMessage="No live devices yet. Scan something to add it."
      />

      {lockouts.length > 0 ? (
        <section className="space-y-3" aria-labelledby="lockouts-heading">
          <h2 id="lockouts-heading" className="text-lg font-semibold text-foreground">
            Lockouts → depot
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {lockouts.map((device) => (
              <li key={device.id}>
                <Panel
                  className={
                    highlightId === device.id
                      ? 'flex h-full flex-col gap-3 p-4 ring-2 ring-accent'
                      : 'flex h-full flex-col gap-3 p-4'
                  }
                >
                  <DeviceThumbnail
                    src={resolveDeviceImage(device)}
                    alt={deviceTitle(device)}
                    size="md"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <HazardChip tier={device.hazard_tier} />
                    <Chip size="sm" variant="secondary">
                      {device.status}
                    </Chip>
                  </div>
                  <Link href={`/devices/${device.id}`} className="text-lg font-semibold text-foreground">
                    {deviceTitle(device)}
                  </Link>
                  <p className="text-sm text-muted">{pieceDescription(device)}</p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    {device.status !== 'DROPOFF_ROUTED' ? (
                      <Button
                        size="sm"
                        onPress={() => {
                          window.location.href = `/depots?from=lockout&device=${encodeURIComponent(device.id)}`;
                        }}
                      >
                        Route to depot
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        isPending={busyId === device.id}
                        onPress={() => void completeDropoff(device.id)}
                      >
                        Mark dropped off
                      </Button>
                    )}
                    {device.status === 'UNLISTED' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        isPending={busyId === device.id}
                        onPress={() => void withdraw(device.id)}
                      >
                        Withdraw
                      </Button>
                    ) : null}
                  </div>
                </Panel>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {others.length > 0 ? (
        <section className="space-y-3" aria-labelledby="mine-heading">
          <h2 id="mine-heading" className="text-lg font-semibold text-foreground">
            Inventory & listed
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {others.map((device) => (
              <li key={device.id}>
                <Panel
                  className={
                    highlightId === device.id
                      ? 'flex h-full flex-col gap-3 p-4 ring-2 ring-accent'
                      : 'flex h-full flex-col gap-3 p-4'
                  }
                >
                  <Link href={`/devices/${device.id}`} className="block space-y-3">
                    <DeviceThumbnail
                      src={resolveDeviceImage(device)}
                      alt={deviceTitle(device)}
                      size="md"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <HazardChip tier={device.hazard_tier} />
                      <Chip size="sm" variant="secondary">
                        {device.status === 'UNLISTED'
                          ? 'In inventory'
                          : device.status}
                      </Chip>
                    </div>
                    <h3 className="text-lg font-semibold text-foreground">{deviceTitle(device)}</h3>
                    <p className="text-sm text-muted">{pieceDescription(device)}</p>
                  </Link>
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    {device.status === 'UNLISTED' ? (
                      <>
                        <Button
                          size="sm"
                          isPending={busyId === device.id}
                          onPress={() => setPublishTarget(device)}
                        >
                          List in catalog
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          isPending={busyId === device.id}
                          onPress={() => void withdraw(device.id)}
                        >
                          Withdraw
                        </Button>
                      </>
                    ) : null}
                    {device.status === 'AVAILABLE' ? (
                      <>
                        <Button
                          size="sm"
                          isPending={busyId === device.id}
                          onPress={() => void unlist(device.id)}
                        >
                          Unlist
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          isPending={busyId === device.id}
                          onPress={() => void withdraw(device.id)}
                        >
                          Withdraw
                        </Button>
                      </>
                    ) : null}
                  </div>
                </Panel>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <MeetupPinPicker
        open={Boolean(publishTarget)}
        onClose={() => setPublishTarget(null)}
        busy={Boolean(publishTarget && busyId === publishTarget.id)}
        initial={publishTarget?.latLng ?? null}
        onConfirm={(value) => {
          if (!publishTarget) {
            return;
          }
          void publish(publishTarget.id, value);
        }}
      />
    </div>
  );
}
