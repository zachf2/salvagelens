import type { DeviceScan } from './device-scan.js';

/**
 * If the scan is a high-voltage lockout, clear teardown steps so DIY teardown
 * never ships to the client. Returns a new object (immutable).
 */
export function applyHazardGate(scan: DeviceScan): DeviceScan {
  if (scan.hazard_tier === 'HIGH_VOLTAGE_LOCKOUT') {
    return {
      ...scan,
      teardown_steps: [],
    };
  }

  return {
    ...scan,
  };
}
