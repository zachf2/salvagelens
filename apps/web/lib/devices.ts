import { HazardTierSchema, type HazardTier } from '@salvagelens/shared';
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

export type DeviceStatus =
  | 'AVAILABLE'
  | 'CLAIMED'
  | 'HANDED_OFF'
  | 'DROPOFF_ROUTED';

/** Explicit shape — avoids z.infer drift across package boundaries. */
export type DeviceRow = {
  id: string;
  brand: string;
  model: string;
  hazard_tier: HazardTier;
  status: DeviceStatus;
  weight_kg: number;
  value_usd: number;
  teardown_steps?: string[] | null;
  scan_payload?: unknown | null;
  location?: unknown | null;
  created_at?: string;
  latLng: LatLng | null;
};

export function normalizeDevice(row: unknown): DeviceRow {
  const parsed = DeviceRowSchema.parse(row);
  return {
    id: parsed.id,
    brand: parsed.brand,
    model: parsed.model,
    hazard_tier: parsed.hazard_tier,
    status: parsed.status,
    weight_kg: Number(parsed.weight_kg),
    value_usd: Number(parsed.value_usd),
    teardown_steps: parsed.teardown_steps,
    scan_payload: parsed.scan_payload,
    location: parsed.location,
    created_at: parsed.created_at,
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

export type DepotRow = {
  id: string;
  name: string;
  address: string;
  certified: boolean;
  location?: unknown | null;
  latLng: LatLng | null;
};

export function normalizeDepot(row: unknown): DepotRow {
  const parsed = DepotRowSchema.parse(row);
  return {
    id: parsed.id,
    name: parsed.name,
    address: parsed.address,
    certified: parsed.certified,
    location: parsed.location,
    latLng: parseGeographyPoint(parsed.location),
  };
}
