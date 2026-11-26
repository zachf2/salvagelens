import type { DeviceScan } from './device-scan.js';

/**
 * If the scan is a high-voltage lockout, clear teardown steps so DIY teardown
 * never ships to the client. Returns a new object (immutable).
 *
 * Pipeline order (Nest VisionModule):
 * 1. `overrideHazardFromText({ brand, model, components, labels })` — may force
 *    `HIGH_VOLTAGE_LOCKOUT` from keywords before trusting the LLM tier.
 * 2. Apply the resulting `hazard_tier` on the scan.
 * 3. `applyHazardGate(scan)` — clears `teardown_steps` when locked out.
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
