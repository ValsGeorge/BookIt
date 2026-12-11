import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.url(),
  PORT: z.coerce.number().default(3000),
  JWT_SECRET: z.string().min(8),
  SMTP_HOST: z.string(),
  SMTP_PORT: z.coerce.number(),
  JWT_ACCESS_SECRET: z.string().min(8),
  JWT_ACCESS_EXPIRATION: z.coerce.number().default(900), // 15 minutes
  JWT_REFRESH_SECRET: z.string().min(8),
  JWT_REFRESH_EXPIRATION: z.coerce.number().default(604800), // 7 days
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  return envSchema.parse(config);
}
