import { z } from 'zod';

export const EnvSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1),
  IFIXIT_API_KEY: z.string().optional(),
  VAPID_PUBLIC_KEY: z.string().min(1),
  VAPID_PRIVATE_KEY: z.string().min(1),
  VAPID_SUBJECT: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3001),
  SUPABASE_JWT_SECRET: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

/** Loose schema for unit/e2e tests that stub services. */
export const TestEnvSchema = EnvSchema.partial({
  SUPABASE_URL: true,
  SUPABASE_SECRET_KEY: true,
  GOOGLE_GENERATIVE_AI_API_KEY: true,
  VAPID_PUBLIC_KEY: true,
  VAPID_PRIVATE_KEY: true,
  VAPID_SUBJECT: true,
});
