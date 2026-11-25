import { z } from 'zod';

export const ClaimDTOSchema = z.object({
  id: z.string().uuid(),
  device_id: z.string().uuid(),
  claimer_id: z.string().uuid(),
  handoff_pin: z.string().regex(/^\d{4}$/),
  status: z.enum(['ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELLED']),
  expires_at: z.string().datetime(),
  created_at: z.string().datetime(),
});

export type ClaimDTO = z.infer<typeof ClaimDTOSchema>;
