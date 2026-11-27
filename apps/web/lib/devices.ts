import { HazardTierSchema, type HazardTier } from '@salvagelens/shared';
import { z } from 'zod';

import { isMissingImageUrlColumnError } from '@/lib/device-images';
import { parseGeographyPoint, type LatLng } from '@/lib/geo';
import { createClient } from '@/lib/supabase/client';

export const DeviceRowSchema = z.object({
  id: z.string().uuid(),
  brand: z.string(),
  model: z.string(),
  hazard_tier: HazardTierSchema,
  status: z.enum([
    'UNLISTED',
    'AVAILABLE',
    'CLAIMED',
    'HANDED_OFF',
    'DROPOFF_ROUTED',
  ]),
  weight_kg: z.union([z.number(), z.string()]),
  value_usd: z.union([z.number(), z.string()]),
  teardown_steps: z.array(z.string()).nullable().optional(),
  scan_payload: z.unknown().nullable().optional(),
  location: z.unknown().nullable().optional(),
  created_at: z.string().optional(),
  donor_id: z.string().uuid().optional(),
  image_url: z.string().nullable().optional(),
  profiles: z
    .object({
      display_name: z.string().nullable().optional(),
      role: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
});

export type DeviceStatus =
  | 'UNLISTED'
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
  donor_id?: string;
  image_url?: string | null;
  owner_name: string;
  owner_role?: string | null;
  latLng: LatLng | null;
};

const PROFILE_EMBED =
  'profiles!devices_donor_id_fkey(display_name, role)';

export const DEVICE_SELECT = [
  'id',
  'brand',
  'model',
  'hazard_tier',
  'status',
  'weight_kg',
  'value_usd',
  'teardown_steps',
  'scan_payload',
  'location',
  'created_at',
  'donor_id',
  'image_url',
  PROFILE_EMBED,
].join(', ');

export const DEVICE_SELECT_LIST = [
  'id',
  'brand',
  'model',
  'hazard_tier',
  'status',
  'weight_kg',
  'value_usd',
  'location',
  'created_at',
  'donor_id',
  'image_url',
  PROFILE_EMBED,
].join(', ');

/** Same selects without image_url — used until hosted migration lands. */
export const DEVICE_SELECT_NO_IMAGE = DEVICE_SELECT.replace(', image_url', '');
export const DEVICE_SELECT_LIST_NO_IMAGE = DEVICE_SELECT_LIST.replace(
  ', image_url',
  '',
);

export function normalizeDevice(row: unknown): DeviceRow {
  const parsed = DeviceRowSchema.parse(row);
  const ownerName =
    parsed.profiles?.display_name?.trim() ||
    (parsed.donor_id ? 'Community donor' : 'Unknown owner');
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
    donor_id: parsed.donor_id,
    image_url: parsed.image_url,
    owner_name: ownerName,
    owner_role: parsed.profiles?.role ?? null,
    latLng: parseGeographyPoint(parsed.location),
  };
}

export function deviceTitle(device: DeviceRow): string {
  return `${device.brand} ${device.model}`.trim();
}

export function formatScanTime(iso?: string): string {
  if (!iso) {
    return 'Scan time unknown';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Scan time unknown';
  }
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

type QueryResult = {
  data: unknown;
  error: { message: string } | null;
};

export async function loadDeviceRows(
  run: (columns: string) => PromiseLike<QueryResult>,
  columnsWithImage: string,
  columnsWithoutImage: string,
): Promise<{ rows: DeviceRow[]; error: string | null }> {
  const first = await run(columnsWithImage);
  if (!first.error) {
    const list = Array.isArray(first.data)
      ? first.data
      : first.data
        ? [first.data]
        : [];
    return { rows: list.map((row) => normalizeDevice(row)), error: null };
  }
  if (!isMissingImageUrlColumnError(first.error.message)) {
    return { rows: [], error: first.error.message };
  }
  const second = await run(columnsWithoutImage);
  if (second.error) {
    return { rows: [], error: second.error.message };
  }
  const list = Array.isArray(second.data)
    ? second.data
    : second.data
      ? [second.data]
      : [];
  return { rows: list.map((row) => normalizeDevice(row)), error: null };
}

export async function loadDeviceById(
  deviceId: string,
): Promise<{ device: DeviceRow | null; error: string | null }> {
  const supabase = createClient();
  const run = (columns: string) =>
    supabase.from('devices').select(columns).eq('id', deviceId).maybeSingle();

  const result = await loadDeviceRows(run, DEVICE_SELECT, DEVICE_SELECT_NO_IMAGE);
  if (result.error) {
    return { device: null, error: result.error };
  }
  return { device: result.rows[0] ?? null, error: null };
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
