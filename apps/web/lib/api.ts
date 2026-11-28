import {
  ClaimChatNotifySchema,
  ClaimDTOSchema,
  DeviceScanSchema,
  PresenceHeartbeatSchema,
  PushSubscriptionSchema,
  VisionScanResponseSchema,
  type ClaimChatNotify,
  type ClaimCreateRequest,
  type ClaimDTO,
  type DeviceContentUpdate,
  type DevicePublishRequest,
  type DeviceScan,
  type PresenceHeartbeat,
  type PushSubscription,
  type VisionScanRequest,
  type VisionScanResponse,
} from '@salvagelens/shared';
import { z } from 'zod';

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

export async function approveClaim(
  accessToken: string,
  claimId: string,
): Promise<ClaimDTO> {
  return apiFetch(
    `/api/v1/claims/${claimId}/approve`,
    { method: 'POST', body: JSON.stringify({}) },
    ClaimDTOSchema,
    accessToken,
  );
}

export async function rejectClaim(
  accessToken: string,
  claimId: string,
): Promise<{ ok: true }> {
  return apiFetch(
    `/api/v1/claims/${claimId}/reject`,
    { method: 'POST', body: JSON.stringify({}) },
    z.object({ ok: z.literal(true) }),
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

export async function updateDeviceContent(
  accessToken: string,
  deviceId: string,
  body: DeviceContentUpdate,
): Promise<{ ok: true; scan: DeviceScan }> {
  return apiFetch(
    `/api/v1/devices/${deviceId}/content`,
    { method: 'POST', body: JSON.stringify(body) },
    z.object({ ok: z.literal(true), scan: DeviceScanSchema }),
    accessToken,
  );
}

export async function publishDevice(
  accessToken: string,
  deviceId: string,
  body: DevicePublishRequest,
): Promise<{ ok: true; device_id: string }> {
  return apiFetch(
    `/api/v1/devices/${deviceId}/publish`,
    { method: 'POST', body: JSON.stringify(body) },
    z.object({ ok: z.literal(true), device_id: z.string().uuid() }),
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

export async function postPushPresence(
  accessToken: string,
  body: PresenceHeartbeat,
): Promise<{ ok: true }> {
  const parsed = PresenceHeartbeatSchema.parse(body);
  return apiFetch(
    '/api/v1/push/presence',
    { method: 'POST', body: JSON.stringify(parsed) },
    z.object({ ok: z.literal(true) }),
    accessToken,
  );
}

export async function postPushClaimChat(
  accessToken: string,
  body: ClaimChatNotify,
): Promise<{ ok: true }> {
  const parsed = ClaimChatNotifySchema.parse(body);
  return apiFetch(
    '/api/v1/push/claim-chat',
    { method: 'POST', body: JSON.stringify(parsed) },
    z.object({ ok: z.literal(true) }),
    accessToken,
  );
}
