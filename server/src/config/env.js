import { z } from 'zod';
import { ConfigError } from '../utils/errors.js';

export const JWT_SECRET_PLACEHOLDER = 'replace-with-at-least-32-random-characters';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z
    .string()
    .min(32, 'must be at least 32 characters')
    .refine((v) => v !== JWT_SECRET_PLACEHOLDER, 'must not be the .env.example placeholder'),
  CORS_ORIGINS: z
    .string()
    .transform((v) =>
      v
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.url()).min(1, 'must list at least one origin')),
  // A hop count for the real proxy chain; `true` would trust any client-supplied X-Forwarded-For.
  TRUST_PROXY: z
    .string()
    .regex(/^(false|\d+)$/, 'must be a hop count (e.g. 1) or "false"')
    .default('false')
    .transform((v) => (v === 'false' ? false : Number(v))),
  // Per-IP auth limits (CR-05).
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .default(15 * 60 * 1000),
  REGISTER_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(5),
  REGISTER_RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .default(60 * 60 * 1000),
  REGISTRATION_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export function loadEnv(source = process.env) {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new ConfigError(`invalid environment: ${problems.join('; ')}`);
  }
  return result.data;
}
