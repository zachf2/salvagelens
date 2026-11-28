import { z } from 'zod';

export const PushSubscriptionSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string(),
    auth: z.string(),
  }),
});

export type PushSubscription = z.infer<typeof PushSubscriptionSchema>;

/** Heartbeat from an open web client — used to skip Web Push while in-app. */
export const PresenceHeartbeatSchema = z.object({
  client_id: z.string().min(1).max(128),
  visible: z.boolean(),
});

export type PresenceHeartbeat = z.infer<typeof PresenceHeartbeatSchema>;

/** Sender asks Nest to push the other claim participant when they are away. */
export const ClaimChatNotifySchema = z.object({
  claim_id: z.string().uuid(),
  preview: z.string().min(1).max(500),
  message_id: z.string().uuid().optional(),
});

export type ClaimChatNotify = z.infer<typeof ClaimChatNotifySchema>;

export const PushNotificationKindSchema = z.enum([
  'match',
  'claim_on_yours',
  'claim_approved',
  'claim_rejected',
  'claim_expiring',
  'depot_reminder',
  'claim_chat',
  'handoff_complete',
  'scan_finished',
]);

export type PushNotificationKind = z.infer<typeof PushNotificationKindSchema>;

export const PushNotificationPayloadSchema = z.object({
  kind: PushNotificationKindSchema,
  title: z.string(),
  body: z.string(),
  device_id: z.string().uuid().optional(),
  claim_id: z.string().uuid().optional(),
  url: z.string().optional(),
  org_name: z.string().optional(),
  part_label: z.string().optional(),
  similarity: z.number().optional(),
});

export type PushNotificationPayload = z.infer<
  typeof PushNotificationPayloadSchema
>;
