'use client';

import {
  DeviceScanSchema,
  type DeviceScan,
  type VisionScanResponse,
} from '@salvagelens/shared';
import { useEffect, useMemo, useState } from 'react';

import { loadDeviceById, type DeviceRow } from '@/lib/devices';
import { useScannerStore } from '@/stores/scanner-store';

/** Build a provisional row from the scan API payload so detail can render immediately. */
export function deviceFromScanResult(
  result: VisionScanResponse,
  viewerLabel = 'You',
): DeviceRow {
  return {
    id: result.device_id,
    brand: result.brand,
    model: result.model,
    hazard_tier: result.hazard_tier,
    status: 'AVAILABLE',
    weight_kg: result.estimated_weight_kg,
    value_usd: result.estimated_total_value_usd,
    teardown_steps: result.teardown_steps,
    scan_payload: result,
    created_at: new Date().toISOString(),
    owner_name: viewerLabel,
    owner_role: null,
    latLng: null,
    image_url: null,
  };
}

function scanFromResult(
  result: VisionScanResponse,
  deviceId: string,
): DeviceScan | null {
  if (result.device_id !== deviceId) {
    return null;
  }
  const parsed = DeviceScanSchema.safeParse(result);
  return parsed.success ? parsed.data : null;
}

export function useDeviceScan(deviceId: string): {
  device: DeviceRow | null;
  scan: DeviceScan | null;
  error: string | null;
  loading: boolean;
  /** True while the open detail page is backed by the just-finished scan payload. */
  fromScanHandoff: boolean;
} {
  const lastResult = useScannerStore((s) => s.lastResult);
  const provisionalScan = useMemo(
    () => (lastResult ? scanFromResult(lastResult, deviceId) : null),
    [deviceId, lastResult],
  );
  const provisionalDevice = useMemo(() => {
    if (!lastResult || lastResult.device_id !== deviceId || !provisionalScan) {
      return null;
    }
    return deviceFromScanResult(lastResult);
  }, [deviceId, lastResult, provisionalScan]);

  const [device, setDevice] = useState<DeviceRow | null>(provisionalDevice);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!provisionalDevice);

  useEffect(() => {
    if (provisionalDevice) {
      setDevice(provisionalDevice);
      setError(null);
      setLoading(false);
    }
  }, [provisionalDevice]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!provisionalDevice) {
        setLoading(true);
      }
      try {
        const { device: row, error: queryError } = await loadDeviceById(deviceId);
        if (cancelled) {
          return;
        }
        if (queryError) {
          // Keep provisional handoff UI if the scan just succeeded.
          if (!provisionalDevice) {
            setError(queryError);
          }
          setLoading(false);
          return;
        }
        if (!row) {
          if (!provisionalDevice) {
            setError('Device not found.');
          }
          setLoading(false);
          return;
        }
        setError(null);
        setDevice(row);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          if (!provisionalDevice) {
            setError(
              err instanceof Error ? err.message : 'Failed to load device',
            );
          }
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [deviceId, provisionalDevice]);

  const scan = useMemo(() => {
    if (provisionalScan) {
      return provisionalScan;
    }
    if (device?.scan_payload) {
      const parsed = DeviceScanSchema.safeParse(device.scan_payload);
      if (parsed.success) {
        return parsed.data;
      }
    }
    if (device) {
      const parsed = DeviceScanSchema.safeParse({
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
      return parsed.success ? parsed.data : null;
    }
    return null;
  }, [device, provisionalScan]);

  return {
    device,
    scan,
    error,
    loading,
    fromScanHandoff: Boolean(provisionalScan),
  };
}
