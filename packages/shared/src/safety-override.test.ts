import { describe, expect, it } from 'vitest';

import { overrideHazardFromText } from './safety-override.js';

describe('overrideHazardFromText', () => {
  it('forces HIGH_VOLTAGE_LOCKOUT for CRT', () => {
    expect(
      overrideHazardFromText({
        brand: 'Sony',
        model: 'Trinitron CRT Monitor',
        components: [],
        labels: [],
      }),
    ).toBe('HIGH_VOLTAGE_LOCKOUT');
  });

  it('forces HIGH_VOLTAGE_LOCKOUT for microwave (case-insensitive)', () => {
    expect(
      overrideHazardFromText({
        brand: 'Generic',
        model: 'COUNTERTOP MICROWAVE 900W',
        components: ['magnetron'],
        labels: [],
      }),
    ).toBe('HIGH_VOLTAGE_LOCKOUT');
  });

  it('forces HIGH_VOLTAGE_LOCKOUT for laser printer fuser', () => {
    expect(
      overrideHazardFromText({
        brand: 'HP',
        model: 'LaserJet',
        components: ['laser printer fuser assembly'],
        labels: ['fuser'],
      }),
    ).toBe('HIGH_VOLTAGE_LOCKOUT');
  });

  it('forces HIGH_VOLTAGE_LOCKOUT for UPS lead-acid', () => {
    expect(
      overrideHazardFromText({
        brand: 'APC',
        model: 'Back-UPS',
        components: 'UPS lead-acid battery bank',
        labels: [],
      }),
    ).toBe('HIGH_VOLTAGE_LOCKOUT');
  });

  it('forces HIGH_VOLTAGE_LOCKOUT for swollen LiPo / battery keywords', () => {
    expect(
      overrideHazardFromText({
        brand: 'Generic',
        model: 'Drone pack',
        components: [],
        labels: ['swollen lipo'],
      }),
    ).toBe('HIGH_VOLTAGE_LOCKOUT');

    expect(
      overrideHazardFromText({
        brand: 'Generic',
        model: 'Power bank',
        components: ['swollen battery cells'],
        labels: [],
      }),
    ).toBe('HIGH_VOLTAGE_LOCKOUT');
  });

  it('returns null for safe low-voltage gear', () => {
    expect(
      overrideHazardFromText({
        brand: 'TP-Link',
        model: 'Archer A7',
        components: ['PCB', 'antennas'],
        labels: ['Wi-Fi router board'],
      }),
    ).toBeNull();
  });
});
