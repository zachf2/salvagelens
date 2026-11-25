import { z } from 'zod';

export const WishlistCreateSchema = z.object({
  org_name: z.string(),
  part_query: z.string(),
  pickup_lat: z.number(),
  pickup_lng: z.number(),
  radius_m: z.number().positive(),
  contact_email: z.string().email(),
});

export type WishlistCreate = z.infer<typeof WishlistCreateSchema>;
