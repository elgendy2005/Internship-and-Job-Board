/**
 * Starts an isolated stack for Playwright: an in-memory MongoDB, the minimum trusted setup
 * (owner email, one career office with an admin email, one company with a recruiter email),
 * then the NestJS API and the web app (dev mode) with the test-only sign-in enabled, and the
 * Development Journey (dev mode) with the committed chapters imported from content/. The web
 * app reaches the API exactly as in production: server-side over HTTP, and through its /api proxy.
 * Nothing else is pre-seeded: the E2E test creates the internship, approval and application in the UI.
 */
import { spawn, spawnSync } from 'node:child_process';
import { CareerOffice, Company, connectDb, syncIndexes, User } from '@ijb/api/database';
import { MongoMemoryServer } from 'mongodb-memory-server';

const PORT = process.env.E2E_PORT ?? '3100';
const API_PORT = process.env.E2E_API_PORT ?? '4100';
const JOURNEY_PORT = process.env.E2E_JOURNEY_PORT ?? '3101';
const mongo = await MongoMemoryServer.create();
const uri = mongo.getUri();
await connectDb(uri, 'ijb_e2e');
await syncIndexes();

// The owner record only exists to satisfy createdBy; the real owner logs in via INITIAL_OWNER_EMAIL.
const placeholder = await User.create({ email: 'system@ijb.test', emailVerified: true, name: 'System', role: 'STUDENT' });
const by = { addedBy: placeholder._id, addedAt: new Date() };
await CareerOffice.create({
  name: 'E2E Career Center',
  university: 'E2E University',
  contactEmail: 'office.e2e@ijb.test',
  adminEmails: [{ email: 'career.e2e@ijb.test', ...by }],
  createdBy: placeholder._id,
});
await Company.create({
  name: 'E2E Robotics',
  slug: 'e2e-robotics',
  industry: 'Robotics',
  contactEmail: 'contact.e2e@ijb.test',
  authorizedEmails: [{ email: 'recruiter.e2e@ijb.test', ...by }],
  createdBy: placeholder._id,
});

// The journey's chapters, exactly as committed in content/ (same script as npm run changelog:import).
const imported = spawnSync('npx', ['tsx', 'api/scripts/import-changelog.ts'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, MONGODB_URI: uri, MONGODB_DB: 'ijb_e2e', MONGODB_DNS_SERVERS: '' },
});
if (imported.status !== 0) throw new Error('Importing the journey chapters failed.');

const secret = process.env.AUTH_SECRET || 'e2e-only-secret-not-for-production-use-0123456789';
const shared = { ...process.env, NODE_ENV: 'development', ENABLE_TEST_AUTH: 'true', AUTH_SECRET: secret, PLATFORM_TIMEZONE: 'Africa/Cairo' };

const api = spawn('npx', ['tsx', 'src/main.ts'], {
  cwd: 'api',
  stdio: 'inherit',
  shell: true,
  env: {
    ...shared,
    API_PORT,
    MONGODB_URI: uri,
    MONGODB_DB: 'ijb_e2e',
    MONGODB_DNS_SERVERS: '',
    WEB_URL: `http://localhost:${PORT}`,
    CHANGELOG_URL: `http://localhost:${JOURNEY_PORT}`,
    INITIAL_OWNER_EMAIL: 'owner.e2e@ijb.test',
    AUTH_GOOGLE_ID: '',
    AUTH_GOOGLE_SECRET: '',
    LOG_LEVEL: 'warn',
  },
});

const child = spawn('npx', ['next', 'dev', '--webpack', '--port', PORT], {
  cwd: 'web',
  stdio: 'inherit',
  shell: true,
  env: {
    ...shared,
    API_INTERNAL_URL: `http://localhost:${API_PORT}`,
    NEXT_DIST_DIR: '.next-e2e',
    // The web app has no database or OAuth secrets; make sure none leak in from a local .env.
    MONGODB_URI: '',
    AUTH_GOOGLE_SECRET: '',
  },
});

const journey = spawn('npx', ['next', 'dev', '--webpack', '--port', JOURNEY_PORT], {
  cwd: 'changelog',
  stdio: 'inherit',
  shell: true,
  env: { ...shared, API_INTERNAL_URL: `http://localhost:${API_PORT}`, NEXT_DIST_DIR: '.next-e2e', MONGODB_URI: '', AUTH_GOOGLE_SECRET: '' },
});

const shutdown = async () => {
  child.kill();
  journey.kill();
  api.kill();
  await mongo.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
child.on('exit', async (code) => {
  api.kill();
  journey.kill();
  await mongo.stop();
  process.exit(code ?? 0);
});
