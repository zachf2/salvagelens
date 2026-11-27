import type { HazardTier } from '@salvagelens/shared';

export const HAZARD_LABEL: Record<HazardTier, string> = {
  HIGH_VOLTAGE_LOCKOUT: 'High-voltage lockout',
  BATTERY_CAUTION: 'Battery caution',
  SAFE_LOW_VOLTAGE: 'Safe low voltage',
};

export const HAZARD_CHIP_COLOR: Record<
  HazardTier,
  'danger' | 'warning' | 'success'
> = {
  HIGH_VOLTAGE_LOCKOUT: 'danger',
  BATTERY_CAUTION: 'warning',
  SAFE_LOW_VOLTAGE: 'success',
};
