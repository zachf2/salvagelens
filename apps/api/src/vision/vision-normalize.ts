import {
  DeviceScanSchema,
  HazardTierSchema,
  SalvagePartKindSchema,
  type DeviceScan,
  type HazardTier,
  type SalvagePartKind,
} from '@salvagelens/shared';
import { z } from 'zod';

const PART_KINDS = SalvagePartKindSchema.options;
const HAZARD_TIERS = HazardTierSchema.options;

/**
 * Very loose schema for generateObject when Google structuredOutputs is off.
 * Models often emit wrong types / casings; we coerce in normalizeVisionObject.
 */
export const VisionLooseSchema = z
  .object({
    brand: z.unknown(),
    model: z.unknown(),
    open_chassis_components: z.unknown().optional(),
    has_persistent_storage: z.unknown().optional(),
    estimated_weight_kg: z.unknown().optional(),
    salvageable_parts: z.unknown().optional(),
    hazard_tier: z.unknown().optional(),
    teardown_steps: z.unknown().optional(),
    ifixit_guide_url: z.unknown().optional().nullable(),
    estimated_total_value_usd: z.unknown().optional(),
  })
  .passthrough();

export type VisionLoose = z.infer<typeof VisionLooseSchema>;

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const n = Number(value);
    if (Number.isFinite(n)) {
      return n;
    }
  }
  return fallback;
}

function asProbability(value: unknown): number {
  let n = asNumber(value, 0);
  // Models often return 0–100 instead of 0–1.
  if (n > 1 && n <= 100) {
    n /= 100;
  }
  return Math.min(1, Math.max(0, n));
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => String(item ?? '').trim())
    .filter((s) => s.length > 0);
}

function asPartKind(value: unknown): SalvagePartKind {
  const raw = String(value ?? 'OTHER')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  return (PART_KINDS as readonly string[]).includes(raw)
    ? (raw as SalvagePartKind)
    : 'OTHER';
}

function asHazardTier(value: unknown): HazardTier {
  const raw = String(value ?? 'SAFE_LOW_VOLTAGE')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if ((HAZARD_TIERS as readonly string[]).includes(raw)) {
    return raw as HazardTier;
  }
  if (raw.includes('LOCKOUT') || raw.includes('HIGH_VOLTAGE') || raw.includes('CRT')) {
    return 'HIGH_VOLTAGE_LOCKOUT';
  }
  if (raw.includes('BATTERY')) {
    return 'BATTERY_CAUTION';
  }
  return 'SAFE_LOW_VOLTAGE';
}

function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'true' || lower === 'yes' || lower === '1') {
      return true;
    }
    if (lower === 'false' || lower === 'no' || lower === '0') {
      return false;
    }
  }
  if (typeof value === 'number') {
    return value !== 0;
  }
  return fallback;
}

function asHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return null;
  }
  try {
    // DeviceScanSchema requires z.string().url()
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

/** Coerce messy Gemini JSON into a DeviceScan that passes DeviceScanSchema. */
export function normalizeVisionObject(raw: VisionLoose): DeviceScan {
  const partsRaw = Array.isArray(raw.salvageable_parts)
    ? raw.salvageable_parts
    : [];

  const salvageable_parts = partsRaw.map((item) => {
    const part =
      item !== null && typeof item === 'object'
        ? (item as Record<string, unknown>)
        : {};
    return {
      kind: asPartKind(part.kind),
      label: String(part.label ?? 'Unknown part').trim() || 'Unknown part',
      salvage_probability: asProbability(part.salvage_probability),
      estimated_value_usd: Math.max(0, asNumber(part.estimated_value_usd, 0)),
    };
  });

  return DeviceScanSchema.parse({
    brand: String(raw.brand ?? 'Unknown').trim() || 'Unknown',
    model: String(raw.model ?? 'Unknown').trim() || 'Unknown',
    open_chassis_components: asStringArray(raw.open_chassis_components),
    has_persistent_storage: asBoolean(raw.has_persistent_storage, false),
    estimated_weight_kg: Math.max(0, asNumber(raw.estimated_weight_kg, 0)),
    salvageable_parts,
    hazard_tier: asHazardTier(raw.hazard_tier),
    teardown_steps: asStringArray(raw.teardown_steps),
    ifixit_guide_url: asHttpUrl(raw.ifixit_guide_url),
    estimated_total_value_usd: Math.max(
      0,
      asNumber(raw.estimated_total_value_usd, 0),
    ),
  });
}
