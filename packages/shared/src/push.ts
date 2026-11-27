import { z } from 'zod';

export const PushSubscriptionSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string(),
    auth: z.string(),
  }),
});

export type PushSubscription = z.infer<typeof PushSubscriptionSchema>;

export const PushNotificationKindSchema = z.enum([
  'match',
  'claim_on_yours',
  'claim_approved',
  'claim_rejected',
  'claim_expiring',
  'depot_reminder',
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
