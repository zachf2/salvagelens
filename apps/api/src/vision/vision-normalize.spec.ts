import { describe, expect, it } from 'vitest';

import { normalizeVisionObject } from './vision-normalize';

describe('normalizeVisionObject', () => {
  it('coerces string numbers, percent probs, casings, and bad URLs', () => {
    const scan = normalizeVisionObject({
      brand: 'Dell',
      model: 'OptiPlex',
      open_chassis_components: ['PSU', 12],
      has_persistent_storage: 'true',
      estimated_weight_kg: '4.5',
      salvageable_parts: [
        {
          kind: 'pcb',
          label: 'Mainboard',
          salvage_probability: 85,
          estimated_value_usd: '12.5',
        },
        {
          kind: 'weird-part',
          label: 'Mystery',
          salvage_probability: 0.2,
          estimated_value_usd: -3,
        },
      ],
      hazard_tier: 'battery caution',
      teardown_steps: ['Unplug', ''],
      ifixit_guide_url: 'not-a-url',
      estimated_total_value_usd: '20',
    });

    expect(scan.brand).toBe('Dell');
    expect(scan.estimated_weight_kg).toBe(4.5);
    expect(scan.has_persistent_storage).toBe(true);
    expect(scan.open_chassis_components).toEqual(['PSU', '12']);
    expect(scan.salvageable_parts[0]).toMatchObject({
      kind: 'PCB',
      salvage_probability: 0.85,
      estimated_value_usd: 12.5,
    });
    expect(scan.salvageable_parts[1]?.kind).toBe('OTHER');
    expect(scan.salvageable_parts[1]?.estimated_value_usd).toBe(0);
    expect(scan.hazard_tier).toBe('BATTERY_CAUTION');
    expect(scan.teardown_steps).toEqual(['Unplug']);
    expect(scan.ifixit_guide_url).toBeNull();
    expect(scan.estimated_total_value_usd).toBe(20);
  });

  it('maps lockout-ish hazard labels and keeps valid https URLs', () => {
    const scan = normalizeVisionObject({
      brand: 'Sony',
      model: 'CRT TV',
      hazard_tier: 'high voltage lockout',
      ifixit_guide_url: 'https://www.ifixit.com/Guide/123',
      salvageable_parts: [],
    });
    expect(scan.hazard_tier).toBe('HIGH_VOLTAGE_LOCKOUT');
    expect(scan.ifixit_guide_url).toBe('https://www.ifixit.com/Guide/123');
  });
});
