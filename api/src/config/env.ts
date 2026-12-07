import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidTimeZone } from '@ijb/shared';
import { z } from 'zod';

/**
 * API environment, validated once at startup. The API is the only process that holds
 * database credentials, OAuth secrets and the session signing key.
 */
const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    MONGODB_DB: z.string().optional(),
    MONGODB_DNS_SERVERS: z.string().optional(),
    AUTH_SECRET: z.string().min(32, 'AUTH_SECRET must be at least 32 characters'),
    /** Public origin of the web app. OAuth redirects and cookies are issued for it. */
    WEB_URL: z.url().optional(),
    /** Legacy name for WEB_URL, kept so existing .env files keep working. */
    AUTH_URL: z.url().optional(),
    CHANGELOG_URL: z.url().default('http://localhost:3001'),
    AUTH_GOOGLE_ID: z.string().optional().default(''),
    AUTH_GOOGLE_SECRET: z.string().optional().default(''),
    INITIAL_OWNER_EMAIL: z.union([z.literal(''), z.email()]).optional().default(''),
    PLATFORM_TIMEZONE: z.string().default('Africa/Cairo').refine(isValidTimeZone, 'Invalid IANA timezone'),
    ENABLE_TEST_AUTH: z.enum(['true', 'false']).optional().default('false'),
    API_DOCS: z.enum(['true', 'false']).optional(),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.ENABLE_TEST_AUTH === 'true') {
      ctx.addIssue({ code: 'custom', path: ['ENABLE_TEST_AUTH'], message: 'Test sign-in must never be enabled in production.' });
    }
    if (env.NODE_ENV === 'production' && (!env.AUTH_GOOGLE_ID || !env.AUTH_GOOGLE_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['AUTH_GOOGLE_ID'], message: 'Google OAuth credentials are required in production.' });
    }
  });

export type ApiEnv = z.output<typeof schema> & { WEB_URL: string; isProduction: boolean };

/**
 * api/ (this project) and the repository root, found by walking up from this module to the
 * package.json named @ijb/api. Works from src/ (tsx) and from the dist/ bundle alike.
 */
function findApiDir(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const pkg = path.join(dir, 'package.json');
    if (existsSync(pkg) && (JSON.parse(readFileSync(pkg, 'utf8')) as { name?: string }).name === '@ijb/api') return dir;
    dir = path.dirname(dir);
  }
  return process.cwd();
}
export const API_DIR = findApiDir();
export const REPO_ROOT = path.resolve(API_DIR, '..');

let cached: ApiEnv | null = null;

export function loadEnv(source: Record<string, string | undefined> = process.env): ApiEnv {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid API environment configuration:\n${problems}\nSee api/.env.example.`);
  }
  const env = parsed.data;
  // Storage and the committed journey screenshots live outside api/; resolve them once.
  process.env.STORAGE_LOCAL_DIR = path.resolve(REPO_ROOT, process.env.STORAGE_LOCAL_DIR || './storage');
  process.env.CHANGELOG_PUBLIC_DIR ??= path.resolve(REPO_ROOT, 'changelog/public');
  cached = {
    ...env,
    WEB_URL: new URL(env.WEB_URL ?? env.AUTH_URL ?? 'http://localhost:3000').origin,
    CHANGELOG_URL: new URL(env.CHANGELOG_URL).origin,
    isProduction: env.NODE_ENV === 'production',
  };
  return cached;
}

export function env(): ApiEnv {
  return cached ?? loadEnv();
}

/** Test sign-in is available only outside production, and only when explicitly enabled. */
export function isTestAuthEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  return process.env.NODE_ENV === 'test' || process.env.ENABLE_TEST_AUTH === 'true';
}

export const isGoogleConfigured = () => Boolean(env().AUTH_GOOGLE_ID && env().AUTH_GOOGLE_SECRET);

/** Test sign-in only accepts addresses on the reserved .test TLD, so it can never impersonate a real account. */
export const TEST_EMAIL_DOMAIN = 'ijb.test';
