import { z } from 'zod';

export const ClaimStatusSchema = z.enum([
  'ACTIVE',
  'COMPLETED',
  'EXPIRED',
  'CANCELLED',
]);

export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

/**
 * Client-facing claim payload after create (and claimer reads that expose the PIN).
 *
 * - `handoff_pin` is **response-only** cleartext (4 digits) for the claimer UI.
 * - The database stores `handoff_pin_hash` (sha256 of pin + claim_id salt), never
 *   the cleartext PIN. Do not treat this schema as a DB row shape.
 */
export const ClaimCreateResultSchema = z.object({
  id: z.string().uuid(),
  device_id: z.string().uuid(),
  claimer_id: z.string().uuid(),
  handoff_pin: z.string().regex(/^\d{4}$/),
  status: ClaimStatusSchema,
  expires_at: z.string().datetime(),
  created_at: z.string().datetime(),
});

export type ClaimCreateResult = z.infer<typeof ClaimCreateResultSchema>;

/** Alias for create / claimer-facing responses that include `handoff_pin`. */
export const ClaimDTOSchema = ClaimCreateResultSchema;

export type ClaimDTO = ClaimCreateResult;
