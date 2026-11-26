import { HazardTierSchema } from '@salvagelens/shared';
import { z } from 'zod';

import { parseGeographyPoint, type LatLng } from '@/lib/geo';

export const DeviceRowSchema = z.object({
  id: z.string().uuid(),
  brand: z.string(),
  model: z.string(),
  hazard_tier: HazardTierSchema,
  status: z.enum(['AVAILABLE', 'CLAIMED', 'HANDED_OFF', 'DROPOFF_ROUTED']),
  weight_kg: z.union([z.number(), z.string()]),
  value_usd: z.union([z.number(), z.string()]),
  teardown_steps: z.array(z.string()).nullable().optional(),
  scan_payload: z.unknown().nullable().optional(),
  location: z.unknown().nullable().optional(),
  created_at: z.string().optional(),
});

export type DeviceRow = z.infer<typeof DeviceRowSchema> & {
  latLng: LatLng | null;
};

export function normalizeDevice(row: unknown): DeviceRow {
  const parsed = DeviceRowSchema.parse(row);
  return {
    ...parsed,
    weight_kg: Number(parsed.weight_kg),
    value_usd: Number(parsed.value_usd),
    latLng: parseGeographyPoint(parsed.location),
  };
}

export const DepotRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  address: z.string(),
  certified: z.boolean(),
  location: z.unknown().nullable().optional(),
});

export type DepotRow = z.infer<typeof DepotRowSchema> & {
  latLng: LatLng | null;
};

export function normalizeDepot(row: unknown): DepotRow {
  const parsed = DepotRowSchema.parse(row);
  return {
    ...parsed,
    latLng: parseGeographyPoint(parsed.location),
  };
}
