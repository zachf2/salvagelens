import { z } from 'zod';

export const SalvagePartKindSchema = z.enum([
  'MOTOR',
  'BATTERY',
  'DISPLAY',
  'PSU',
  'SENSOR',
  'PCB',
  'OTHER',
]);

export type SalvagePartKind = z.infer<typeof SalvagePartKindSchema>;
