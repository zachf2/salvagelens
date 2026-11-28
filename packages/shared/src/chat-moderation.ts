import { z } from 'zod';

/** Client/API schema for posting a claim chat message. */
export const ClaimMessageCreateSchema = z.object({
  body: z.string().trim().min(1).max(1000),
});

export type ClaimMessageCreate = z.infer<typeof ClaimMessageCreateSchema>;

export const ClaimMessageSchema = z.object({
  id: z.string().uuid(),
  claim_id: z.string().uuid(),
  sender_id: z.string().uuid(),
  body: z.string(),
  created_at: z.string().datetime(),
});

export type ClaimMessage = z.infer<typeof ClaimMessageSchema>;

const BLOCKED =
  /\b(fuck|shit|bitch|asshole|cunt|nigger|faggot|retard|kys)\b|kill yourself/i;

/**
 * Client-side preview of server censorship rules.
 * Server RPC remains authoritative.
 */
export function moderateClaimMessage(raw: string): {
  ok: true;
  body: string;
} | {
  ok: false;
  reason: string;
} {
  const body = raw.trim();
  if (body.length === 0) {
    return { ok: false, reason: 'Message is empty' };
  }
  if (body.length > 1000) {
    return { ok: false, reason: 'Message is too long' };
  }
  if (BLOCKED.test(body)) {
    return { ok: false, reason: 'Message blocked' };
  }
  return { ok: true, body };
}
