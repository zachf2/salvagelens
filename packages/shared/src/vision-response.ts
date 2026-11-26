import { z } from 'zod';

import { DeviceScanSchema } from './device-scan.js';

/** `POST /api/v1/vision/scan` success body. */
export const VisionScanResponseSchema = DeviceScanSchema.extend({
  device_id: z.string().uuid(),
});

export type VisionScanResponse = z.infer<typeof VisionScanResponseSchema>;
