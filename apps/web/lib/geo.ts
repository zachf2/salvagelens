import { z } from 'zod';

const GeoJsonPointSchema = z.object({
  type: z.literal('Point'),
  coordinates: z.tuple([z.number(), z.number()]),
});

export type LatLng = {
  lat: number;
  lng: number;
};

/** PostGIS EWKB hex for a 2D point, with or without an SRID. */
function parseEwkbPoint(hex: string): LatLng | null {
  if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length < 42 || hex.length % 2 !== 0) {
    return null;
  }

  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }

  const view = new DataView(bytes.buffer);
  const littleEndian = bytes[0] === 1;
  let offset = 1;
  const type = view.getUint32(offset, littleEndian);
  offset += 4;
  const geometryType = type & 0xff;
  if (geometryType !== 1) {
    return null;
  }
  if ((type & 0x20000000) !== 0) {
    offset += 4;
  }
  if (offset + 16 > bytes.length) {
    return null;
  }

  const lng = view.getFloat64(offset, littleEndian);
  const lat = view.getFloat64(offset + 8, littleEndian);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  return { lat, lng };
}

/**
 * Parse PostGIS / Supabase geography values into lat/lng.
 * Accepts GeoJSON objects, GeoJSON strings, EWKB hex, or null.
 */
export function parseGeographyPoint(value: unknown): LatLng | null {
  if (value === null || value === undefined) {
    return null;
  }

  let candidate: unknown = value;
  if (typeof value === 'string') {
    const ewkb = parseEwkbPoint(value);
    if (ewkb) {
      return ewkb;
    }
    try {
      candidate = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }

  const parsed = GeoJsonPointSchema.safeParse(candidate);
  if (!parsed.success) {
    return null;
  }

  const [lng, lat] = parsed.data.coordinates;
  return { lat, lng };
}
