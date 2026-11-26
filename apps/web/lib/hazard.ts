import type { HazardTier } from '@salvagelens/shared';

export const HAZARD_LABEL: Record<HazardTier, string> = {
  HIGH_VOLTAGE_LOCKOUT: 'High-voltage lockout',
  BATTERY_CAUTION: 'Battery caution',
  SAFE_LOW_VOLTAGE: 'Safe low voltage',
};

export const HAZARD_CLASS: Record<HazardTier, string> = {
  HIGH_VOLTAGE_LOCKOUT: 'hazard-lockout',
  BATTERY_CAUTION: 'hazard-battery',
  SAFE_LOW_VOLTAGE: 'hazard-safe',
};
