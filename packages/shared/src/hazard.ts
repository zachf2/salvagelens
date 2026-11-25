import { z } from 'zod';

export const HazardTierSchema = z.enum([
  'HIGH_VOLTAGE_LOCKOUT',
  'BATTERY_CAUTION',
  'SAFE_LOW_VOLTAGE',
]);

export type HazardTier = z.infer<typeof HazardTierSchema>;
