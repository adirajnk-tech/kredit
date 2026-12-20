import { z } from 'zod';

/**
 * Runtime configuration, validated once at startup.
 * Every variable is documented in `.env.example` and `docs/operations/configuration.md`.
 */
const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().positive().default(3000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    PUBLIC_BASE_URL: z.url().default('http://localhost:3000'),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:8081,http://localhost:19006')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),

    DATABASE_URL: z.string().min(1),
    DATABASE_SSL: booleanString,
    DATABASE_POOL_MAX: z.coerce.number().int().positive().default(5),

    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    JWT_ISSUER: z.string().default('kredit-api'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),

    /** Secret pepper for phone-number hashes (contact matching) and job OTPs. */
    HASH_PEPPER: z.string().min(32, 'HASH_PEPPER must be at least 32 characters'),

    /** Firebase project whose ID tokens are accepted (phone OTP and Google sign-in). */
    FIREBASE_PROJECT_ID: z.string().optional(),
    /** Accept `dev:<phone>` tokens instead of Firebase. Never allowed in production. */
    AUTH_DEV_LOGIN: booleanString,

    /** Shared secret for scheduled maintenance calls (GitHub Actions cron). */
    CRON_SECRET: z.string().min(16).optional(),

    /** Optional. Expo access token for push; push works without it for most projects. */
    EXPO_ACCESS_TOKEN: z.string().optional(),
    /** Turn on push notifications through the Expo push service. */
    PUSH_ENABLED: booleanString,
    /**
     * Optional WhatsApp alerts (Meta WhatsApp Cloud API). Paid per template message, so leave
     * unset for the free pilot; the app's Share-on-WhatsApp links cost nothing.
     */
    WHATSAPP_TOKEN: z.string().optional(),
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
    WHATSAPP_TEMPLATE: z.string().default('kredit_alert'),
    WHATSAPP_TEMPLATE_LANGUAGE: z.string().default('en'),
    /** Optional photo uploads through Supabase Storage. */
    SUPABASE_URL: z.url().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
    STORAGE_BUCKET: z.string().default('kredit-public'),

    /**
     * Key for encrypted columns (admin 2FA secrets). Required in production. Like HASH_PEPPER,
     * keep it in a password manager: losing it means every admin must be re-invited.
     */
    DATA_ENCRYPTION_KEY: z
      .string()
      .min(32, 'DATA_ENCRYPTION_KEY must be at least 32 characters')
      .optional(),
    /** Where the admin portal is served. Invite links point here and it is allowed by CORS. */
    ADMIN_PORTAL_URL: z.url().default('http://localhost:5174'),
    /** Email for the first admin owner; see bootstrapFirstOwner. Remove once the owner exists. */
    ADMIN_BOOTSTRAP_EMAIL: z.email().optional(),
    /** How long an admin sign-in lasts before the authenticator code is asked again. */
    STAFF_SESSION_HOURS: z.coerce.number().int().min(1).max(24).default(8),

    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(120),
    AUTH_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(10),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.AUTH_DEV_LOGIN) {
      ctx.addIssue({
        code: 'custom',
        path: ['AUTH_DEV_LOGIN'],
        message: 'Dev login must be disabled in production',
      });
    }
    if (env.NODE_ENV === 'production' && !env.DATA_ENCRYPTION_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATA_ENCRYPTION_KEY'],
        message: 'Set DATA_ENCRYPTION_KEY in production',
      });
    }
    if (!env.AUTH_DEV_LOGIN && !env.FIREBASE_PROJECT_ID) {
      ctx.addIssue({
        code: 'custom',
        path: ['FIREBASE_PROJECT_ID'],
        message: 'Set FIREBASE_PROJECT_ID, or enable AUTH_DEV_LOGIN outside production',
      });
    }
  });

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return parsed.data;
}
