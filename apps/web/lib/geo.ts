import { z } from 'zod';

const GeoJsonPointSchema = z.object({
  type: z.literal('Point'),
  coordinates: z.tuple([z.number(), z.number()]),
});

export type LatLng = {
  lat: number;
  lng: number;
};

/**
 * Parse PostGIS / Supabase geography values into lat/lng.
 * Accepts GeoJSON objects, GeoJSON strings, or null.
 */
export function parseGeographyPoint(value: unknown): LatLng | null {
  if (value === null || value === undefined) {
    return null;
  }

  let candidate: unknown = value;
  if (typeof value === 'string') {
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
