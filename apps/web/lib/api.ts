import {
  ClaimDTOSchema,
  PushSubscriptionSchema,
  VisionScanResponseSchema,
  type ClaimCreateRequest,
  type ClaimDTO,
  type PushSubscription,
  type VisionScanRequest,
  type VisionScanResponse,
} from '@salvagelens/shared';
import { z } from 'zod';

const LeaderboardEntrySchema = z.object({
  key: z.string(),
  kind: z.enum(['org', 'user']),
  kg_diverted: z.number(),
  value_saved_usd: z.number(),
});

const LeaderboardResponseSchema = z.object({
  entries: z.array(LeaderboardEntrySchema),
});

export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

function apiBaseUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_URL;
  if (!base || base.length === 0) {
    throw new Error('NEXT_PUBLIC_API_URL is not configured');
  }
  return base.replace(/\/$/, '');
}

async function apiFetch<T>(
  path: string,
  init: RequestInit,
  schema: z.ZodType<T>,
  accessToken: string,
): Promise<T> {
  const response = await fetch(`${apiBaseUrl()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers ?? {}),
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text.length > 0 ? text : `Request failed (${response.status})`);
  }

  const json: unknown = await response.json();
  return schema.parse(json);
}

export async function postVisionScan(
  accessToken: string,
  body: VisionScanRequest,
): Promise<VisionScanResponse> {
  return apiFetch(
    '/api/v1/vision/scan',
    { method: 'POST', body: JSON.stringify(body) },
    VisionScanResponseSchema,
    accessToken,
  );
}

export async function postClaim(
  accessToken: string,
  body: ClaimCreateRequest,
): Promise<ClaimDTO> {
  return apiFetch(
    '/api/v1/claims',
    { method: 'POST', body: JSON.stringify(body) },
    ClaimDTOSchema,
    accessToken,
  );
}

export async function completeClaim(
  accessToken: string,
  claimId: string,
  pin: string,
): Promise<{ ok: true }> {
  return apiFetch(
    `/api/v1/claims/${claimId}/complete`,
    { method: 'POST', body: JSON.stringify({ pin }) },
    z.object({ ok: z.literal(true) }),
    accessToken,
  );
}

export async function postPushSubscribe(
  accessToken: string,
  body: PushSubscription,
): Promise<{ ok: true }> {
  const parsed = PushSubscriptionSchema.parse(body);
  return apiFetch(
    '/api/v1/push/subscribe',
    { method: 'POST', body: JSON.stringify(parsed) },
    z.object({ ok: z.literal(true) }),
    accessToken,
  );
}

export async function getImpactLeaderboard(
  accessToken: string,
): Promise<{ entries: LeaderboardEntry[] }> {
  return apiFetch(
    '/api/v1/impact/leaderboard',
    { method: 'GET' },
    LeaderboardResponseSchema,
    accessToken,
  );
}
