import { z } from 'zod';

export const VisionScanRequestSchema = z.object({
  // Client + Nest both cap model frames at 2; allow a little headroom.
  frames_base64: z.array(z.string().min(1)).min(1).max(4),
  mime_type: z.enum(['image/jpeg', 'image/png', 'image/webp']).default('image/jpeg'),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export type VisionScanRequest = z.infer<typeof VisionScanRequestSchema>;
