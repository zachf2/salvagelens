import { describe, expect, it } from 'vitest';
import type { DeviceScan } from '@salvagelens/shared';

import { VisionService } from './vision.service';

function baseScan(overrides: Partial<DeviceScan> = {}): DeviceScan {
  return {
    brand: 'Generic',
    model: 'Widget',
    open_chassis_components: ['PCB'],
    has_persistent_storage: false,
    estimated_weight_kg: 1,
    salvageable_parts: [
      {
        kind: 'PCB',
        label: 'main board',
        salvage_probability: 0.8,
        estimated_value_usd: 5,
      },
    ],
    hazard_tier: 'SAFE_LOW_VOLTAGE',
    teardown_steps: ['Unplug', 'Remove screws', 'Lift board'],
    ifixit_guide_url: null,
    estimated_total_value_usd: 5,
    ...overrides,
  };
}

describe('VisionService.applyHazardPipeline', () => {
  const service = Object.create(VisionService.prototype) as VisionService;

  it('clears teardown_steps when LLM already returns HIGH_VOLTAGE_LOCKOUT', () => {
    const result = service.applyHazardPipeline(
      baseScan({
        hazard_tier: 'HIGH_VOLTAGE_LOCKOUT',
        teardown_steps: ['Do not follow'],
      }),
    );
    expect(result.hazard_tier).toBe('HIGH_VOLTAGE_LOCKOUT');
    expect(result.teardown_steps).toEqual([]);
  });

  it('keyword override forces lockout and clears steps (microwave)', () => {
    const result = service.applyHazardPipeline(
      baseScan({
        brand: 'Generic',
        model: 'Countertop Microwave 900W',
        hazard_tier: 'SAFE_LOW_VOLTAGE',
        teardown_steps: ['Open door', 'Pull magnetron'],
      }),
    );
    expect(result.hazard_tier).toBe('HIGH_VOLTAGE_LOCKOUT');
    expect(result.teardown_steps).toEqual([]);
  });

  it('keeps steps for SAFE_LOW_VOLTAGE without lockout keywords', () => {
    const steps = ['Unplug', 'Remove screws'];
    const result = service.applyHazardPipeline(
      baseScan({
        hazard_tier: 'SAFE_LOW_VOLTAGE',
        teardown_steps: steps,
      }),
    );
    expect(result.hazard_tier).toBe('SAFE_LOW_VOLTAGE');
    expect(result.teardown_steps).toEqual(steps);
  });
});
