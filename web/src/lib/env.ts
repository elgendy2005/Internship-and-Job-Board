import 'server-only';
import { isValidTimeZone } from '@ijb/shared';
import { z } from 'zod';

/**
 * Server environment, validated once at startup. Secrets never reach the client bundle:
 * this module is server-only and nothing here is prefixed with NEXT_PUBLIC_.
 */
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    MONGODB_DB: z.string().optional(),
    MONGODB_DNS_SERVERS: z.string().optional(),
    AUTH_SECRET: z.string().min(32, 'AUTH_SECRET must be at least 32 characters'),
    AUTH_URL: z.url().optional(),
    AUTH_GOOGLE_ID: z.string().optional().default(''),
    AUTH_GOOGLE_SECRET: z.string().optional().default(''),
    INITIAL_OWNER_EMAIL: z.union([z.literal(''), z.email()]).optional().default(''),
    PLATFORM_TIMEZONE: z.string().default('Africa/Cairo').refine(isValidTimeZone, 'Invalid IANA timezone'),
    ENABLE_TEST_AUTH: z.enum(['true', 'false']).optional().default('false'),
    WEB_URL: z.url().default('http://localhost:3000'),
    CHANGELOG_URL: z.url().default('http://localhost:3001'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.ENABLE_TEST_AUTH === 'true') {
      ctx.addIssue({ code: 'custom', path: ['ENABLE_TEST_AUTH'], message: 'Test sign-in must never be enabled in production.' });
    }
    if (env.NODE_ENV === 'production' && (!env.AUTH_GOOGLE_ID || !env.AUTH_GOOGLE_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['AUTH_GOOGLE_ID'], message: 'Google OAuth credentials are required in production.' });
    }
  });

/** `next build` imports server modules to analyse routes; real secrets are only required at runtime. */
const isBuildPhase = process.env.NEXT_PHASE === 'phase-production-build';

function load() {
  const source: Record<string, string | undefined> = { ...process.env };
  if (isBuildPhase) {
    const placeholders: Record<string, string> = {
      MONGODB_URI: 'mongodb://build-placeholder:27017',
      AUTH_SECRET: 'build-phase-placeholder-secret-not-used-at-runtime',
      AUTH_GOOGLE_ID: 'build-placeholder',
      AUTH_GOOGLE_SECRET: 'build-placeholder',
    };
    for (const [k, v] of Object.entries(placeholders)) if (!source[k]) source[k] = v;
    source.ENABLE_TEST_AUTH = 'false';
  }
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}\nSee .env.example.`);
  }
  return parsed.data;
}

export const env = load();

/** Test sign-in is available only outside production, and only when explicitly enabled. */
export function isTestAuthEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  return process.env.NODE_ENV === 'test' || process.env.ENABLE_TEST_AUTH === 'true';
}

export const isGoogleConfigured = () => Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET);

/** Test sign-in only accepts addresses on the reserved .test TLD, so it can never impersonate a real account. */
export const TEST_EMAIL_DOMAIN = 'ijb.test';
