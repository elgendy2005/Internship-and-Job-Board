import 'server-only';
import { z } from 'zod';

/**
 * The web app is a frontend only: it holds no database credentials and no OAuth secrets.
 * It needs to know where the API is (server side) and a few public URLs.
 */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Where the Next.js server reaches the API (container network or localhost). */
  API_INTERNAL_URL: z.url().default('http://localhost:4000'),
  CHANGELOG_URL: z.url().default('http://localhost:3001'),
  PLATFORM_TIMEZONE: z.string().default('Africa/Cairo'),
});

export const env = schema.parse(process.env);

/** Test sign-in only accepts addresses on the reserved .test TLD. The API enforces this too. */
export const TEST_EMAIL_DOMAIN = 'ijb.test';
