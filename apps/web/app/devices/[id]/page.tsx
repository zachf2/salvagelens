'use client';

import { Button, Chip } from '@heroui/react';
import {
  DeviceScanSchema,
  type SalvageablePart,
} from '@salvagelens/shared';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { ClaimButton } from '@/components/claims/ClaimButton';
import { HazardLockoutBanner } from '@/components/scan/HazardLockoutBanner';
import { TeardownSafetyGate } from '@/components/scan/TeardownSafetyGate';
import { HazardChip } from '@/components/ui/hazard-chip';
import { Panel } from '@/components/ui/panel';
import { normalizeDevice, type DeviceRow } from '@/lib/devices';
import { createClient } from '@/lib/supabase/client';
import { useScannerStore } from '@/stores/scanner-store';

export default function DeviceDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const deviceId = params.id;
  const lastResult = useScannerStore((s) => s.lastResult);
  const [device, setDevice] = useState<DeviceRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lockoutOpen, setLockoutOpen] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const supabase = createClient();
        const { data, error: queryError } = await supabase
          .from('devices')
          .select(
            'id, brand, model, hazard_tier, status, weight_kg, value_usd, teardown_steps, scan_payload, location, created_at',
          )
          .eq('id', deviceId)
          .maybeSingle();

        if (cancelled) {
          return;
        }
        if (queryError) {
          setError(queryError.message);
          return;
        }
        if (!data) {
          setError('Device not found.');
          return;
        }
        setDevice(normalizeDevice(data));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load device');
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  const scan = useMemo(() => {
    if (lastResult && lastResult.device_id === deviceId) {
      return DeviceScanSchema.parse(lastResult);
    }
    if (device?.scan_payload) {
      const parsed = DeviceScanSchema.safeParse(device.scan_payload);
      if (parsed.success) {
        return parsed.data;
      }
    }
    if (device) {
      return DeviceScanSchema.parse({
        brand: device.brand,
        model: device.model,
        open_chassis_components: [],
        has_persistent_storage: false,
        estimated_weight_kg: Number(device.weight_kg),
        salvageable_parts: [],
        hazard_tier: device.hazard_tier,
        teardown_steps: device.teardown_steps ?? [],
        ifixit_guide_url: null,
        estimated_total_value_usd: Number(device.value_usd),
      });
    }
    return null;
  }, [device, deviceId, lastResult]);

  if (error) {
    return (
      <Panel className="p-5 text-sm text-danger" role="alert">
        {error}
      </Panel>
    );
  }

  if (!device || !scan) {
    return <Panel className="p-5 text-sm text-muted">Loading device…</Panel>;
  }

  const isLockout = scan.hazard_tier === 'HIGH_VOLTAGE_LOCKOUT';

  return (
    <section className="space-y-5">
      {isLockout && lockoutOpen ? (
        <HazardLockoutBanner
          brand={scan.brand}
          model={scan.model}
          onAcknowledge={() => setLockoutOpen(false)}
        />
      ) : null}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <HazardChip tier={scan.hazard_tier} />
          <Chip size="sm" variant="secondary">
            {device.status}
          </Chip>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">
          {scan.brand} {scan.model}
        </h1>
        <p className="text-sm text-muted">
          {scan.estimated_weight_kg.toFixed(1)} kg · $
          {scan.estimated_total_value_usd.toFixed(2)} estimated salvage
        </p>
      </div>

      <Panel className="space-y-3 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
          Salvageable parts
        </h2>
        {scan.salvageable_parts.length === 0 ? (
          <p className="text-sm text-muted">No DIY-safe parts listed.</p>
        ) : (
          <ul className="space-y-2">
            {scan.salvageable_parts.map((part: SalvageablePart) => (
              <li
                key={`${part.kind}-${part.label}`}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span className="text-foreground">
                  <Chip size="sm" variant="secondary" className="mr-2">
                    {part.kind}
                  </Chip>
                  {part.label}
                </span>
                <span className="tabular-nums text-muted">
                  ${part.estimated_value_usd.toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <TeardownSafetyGate scan={scan} />

      <Panel className="flex flex-wrap items-center gap-3 p-5">
        {isLockout ? (
          <Button onPress={() => router.push('/depots')}>Route to depot</Button>
        ) : device.status === 'AVAILABLE' ? (
          <ClaimButton deviceId={device.id} />
        ) : null}
        <Button variant="secondary" onPress={() => router.push('/map')}>
          View on map
        </Button>
      </Panel>
    </section>
  );
}
