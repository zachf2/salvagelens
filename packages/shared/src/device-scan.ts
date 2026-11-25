import { z } from 'zod';

import { HazardTierSchema } from './hazard.js';
import { SalvagePartKindSchema } from './parts.js';

export const SalvageablePartSchema = z.object({
  kind: SalvagePartKindSchema,
  label: z.string(),
  salvage_probability: z.number().min(0).max(1),
  estimated_value_usd: z.number().nonnegative(),
});

export type SalvageablePart = z.infer<typeof SalvageablePartSchema>;

export const DeviceScanSchema = z.object({
  brand: z.string(),
  model: z.string(),
  open_chassis_components: z.array(z.string()),
  has_persistent_storage: z.boolean(),
  estimated_weight_kg: z.number().nonnegative(),
  salvageable_parts: z.array(SalvageablePartSchema),
  hazard_tier: HazardTierSchema,
  teardown_steps: z.array(z.string()),
  ifixit_guide_url: z.string().url().nullable(),
  estimated_total_value_usd: z.number().nonnegative(),
});

export type DeviceScan = z.infer<typeof DeviceScanSchema>;
