'use client';

import { DeviceScanSchema } from '@salvagelens/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { ClaimButton } from '@/components/claims/ClaimButton';
import { HazardLockoutBanner } from '@/components/scan/HazardLockoutBanner';
import { TeardownSafetyGate } from '@/components/scan/TeardownSafetyGate';
import { Island } from '@/components/ui/island';
import { normalizeDevice, type DeviceRow } from '@/lib/devices';
import { HAZARD_CLASS, HAZARD_LABEL } from '@/lib/hazard';
import { createClient } from '@/lib/supabase/client';
import { useScannerStore } from '@/stores/scanner-store';
import { cn } from '@/lib/cn';

export default function DeviceDetailPage() {
  const params = useParams<{ id: string }>();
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
      <Island className="p-5 text-sm text-hazard-lockout" role="alert">
        {error}
      </Island>
    );
  }

  if (!device || !scan) {
    return <Island className="p-5 text-sm text-ink-muted">Loading device…</Island>;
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
          <span className={cn('tag-pill', HAZARD_CLASS[scan.hazard_tier])}>
            {HAZARD_LABEL[scan.hazard_tier]}
          </span>
          <span className="tag-pill border border-island-border bg-white/5 text-ink-secondary">
            {device.status}
          </span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-ink">
          {scan.brand} {scan.model}
        </h1>
        <p className="text-sm text-ink-muted">
          {scan.estimated_weight_kg.toFixed(1)} kg · $
          {scan.estimated_total_value_usd.toFixed(2)} estimated salvage
        </p>
      </div>

      <Island className="space-y-3 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Salvageable parts
        </h2>
        {scan.salvageable_parts.length === 0 ? (
          <p className="text-sm text-ink-muted">No DIY-safe parts listed.</p>
        ) : (
          <ul className="space-y-2">
            {scan.salvageable_parts.map((part) => (
              <li
                key={`${part.kind}-${part.label}`}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span className="text-ink">
                  <span className="tag-pill mr-2 border border-island-border bg-white/5 text-ink-secondary">
                    {part.kind}
                  </span>
                  {part.label}
                </span>
                <span className="tabular-nums text-ink-muted">
                  ${(part.estimated_value_usd).toFixed(2)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Island>

      <TeardownSafetyGate scan={scan} />

      <Island className="flex flex-wrap items-center gap-3 p-5">
        {isLockout ? (
          <Link
            href="/depots"
            className="inline-flex h-11 items-center rounded-xl bg-accent px-4 text-sm font-medium text-ink hover:bg-accent-hover"
          >
            Route to depot
          </Link>
        ) : device.status === 'AVAILABLE' ? (
          <ClaimButton deviceId={device.id} />
        ) : null}
        <Link
          href="/map"
          className="inline-flex h-11 items-center rounded-xl border border-island-border bg-white/5 px-4 text-sm font-medium text-ink hover:bg-white/10"
        >
          View on map
        </Link>
      </Island>
    </section>
  );
}
