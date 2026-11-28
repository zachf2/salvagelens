import { z } from 'zod';

/** Body for `POST /api/v1/devices/:id/publish`. */
export const DevicePublishRequestSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().trim().max(200).optional().nullable(),
  hide_until_approved: z.boolean().default(true),
});

export type DevicePublishRequest = z.infer<typeof DevicePublishRequestSchema>;

export const DeviceMeetupSchema = z.object({
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  label: z.string().nullable(),
  exact: z.boolean(),
  hide_until_approved: z.boolean(),
});

export type DeviceMeetup = z.infer<typeof DeviceMeetupSchema>;
