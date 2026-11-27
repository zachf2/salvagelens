'use client';

import { DeviceScanSchema, type DeviceScan } from '@salvagelens/shared';
import { useEffect, useMemo, useState } from 'react';

import { loadDeviceById, type DeviceRow } from '@/lib/devices';
import { useScannerStore } from '@/stores/scanner-store';

export function useDeviceScan(deviceId: string): {
  device: DeviceRow | null;
  scan: DeviceScan | null;
  error: string | null;
} {
  const lastResult = useScannerStore((s) => s.lastResult);
  const [device, setDevice] = useState<DeviceRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { device: row, error: queryError } = await loadDeviceById(deviceId);
        if (cancelled) {
          return;
        }
        if (queryError) {
          setError(queryError);
          return;
        }
        if (!row) {
          setError('Device not found.');
          return;
        }
        setError(null);
        setDevice(row);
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

  return { device, scan, error };
}
