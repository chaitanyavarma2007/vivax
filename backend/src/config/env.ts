import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  CSRF_COOKIE_NAME: z.string().default('vivax_csrf'),
  UPLOAD_DIR: z.string().default('./uploads/recordings'),
  MAX_RECORDING_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  MAX_RECORDING_SECONDS: z.coerce.number().int().positive().default(300),
  SESSION_EXPIRATION_INTERVAL_MS: z.coerce.number().int().positive().default(15000),
});

function loadEnv() {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const raw = {
    ...process.env,
    DATABASE_URL:
      process.env.DATABASE_URL ??
      (nodeEnv === 'test'
        ? 'postgresql://vivax_user:vivax_test_password@localhost:5432/vivax_test_db?schema=public'
        : undefined),
    JWT_ACCESS_SECRET:
      process.env.JWT_ACCESS_SECRET ??
      (nodeEnv !== 'production' ? 'dev-only-access-secret-key-not-for-prod-123456' : undefined),
    JWT_REFRESH_SECRET:
      process.env.JWT_REFRESH_SECRET ??
      (nodeEnv !== 'production' ? 'dev-only-refresh-secret-key-not-for-prod-123456' : undefined),
  };

  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  return parsed.data;
}

export const env = loadEnv();
