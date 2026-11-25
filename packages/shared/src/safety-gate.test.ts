import { describe, expect, it } from 'vitest';

import type { DeviceScan } from './device-scan.js';
import { applyHazardGate } from './safety-gate.js';

function baseScan(overrides: Partial<DeviceScan>): DeviceScan {
  return {
    brand: 'Generic',
    model: 'Countertop Microwave 900W',
    open_chassis_components: ['magnetron', 'HV capacitor'],
    has_persistent_storage: false,
    estimated_weight_kg: 12.5,
    salvageable_parts: [],
    hazard_tier: 'SAFE_LOW_VOLTAGE',
    teardown_steps: ['Unplug', 'Remove screws', 'Lift board'],
    ifixit_guide_url: null,
    estimated_total_value_usd: 0,
    ...overrides,
  };
}

describe('applyHazardGate', () => {
  it('clears teardown_steps on HIGH_VOLTAGE_LOCKOUT', () => {
    const locked = baseScan({
      hazard_tier: 'HIGH_VOLTAGE_LOCKOUT',
      teardown_steps: ['Do not attempt', 'Dangerous capacitor'],
    });

    const gated = applyHazardGate(locked);

    expect(gated.teardown_steps).toEqual([]);
    expect(gated.hazard_tier).toBe('HIGH_VOLTAGE_LOCKOUT');
    expect(locked.teardown_steps).toHaveLength(2);
  });

  it('preserves teardown_steps for SAFE_LOW_VOLTAGE', () => {
    const safe = baseScan({
      brand: 'TP-Link',
      model: 'Archer A7',
      hazard_tier: 'SAFE_LOW_VOLTAGE',
      teardown_steps: ['Remove case screws', 'Lift PCB'],
      estimated_total_value_usd: 8,
    });

    const gated = applyHazardGate(safe);

    expect(gated.teardown_steps).toEqual(['Remove case screws', 'Lift PCB']);
  });

  it('preserves teardown_steps for BATTERY_CAUTION', () => {
    const caution = baseScan({
      hazard_tier: 'BATTERY_CAUTION',
      teardown_steps: ['Discharge battery', 'Disconnect pack'],
    });

    const gated = applyHazardGate(caution);

    expect(gated.teardown_steps).toEqual(['Discharge battery', 'Disconnect pack']);
  });
});
