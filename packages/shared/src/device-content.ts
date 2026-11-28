import { z } from 'zod';

import { SalvageablePartSchema } from './device-scan.js';

/** Owner edits to the fields shown on a device page. Hazard tier is not included. */
export const DeviceContentUpdateSchema = z.object({
  brand: z.string().trim().min(1, 'Brand is required').max(80),
  model: z.string().trim().min(1, 'Model is required').max(120),
  estimated_weight_kg: z
    .number()
    .nonnegative('Weight cannot be negative')
    .max(5000),
  estimated_total_value_usd: z
    .number()
    .nonnegative('Value cannot be negative')
    .max(1_000_000),
  teardown_steps: z.array(z.string().trim().min(1).max(400)).max(40),
  salvageable_parts: z
    .array(
      SalvageablePartSchema.extend({
        label: z.string().trim().min(1, 'Each part needs a label').max(160),
      }),
    )
    .max(40),
});

export type DeviceContentUpdate = z.infer<typeof DeviceContentUpdateSchema>;
