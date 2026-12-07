/**
 * Starts an isolated stack for Playwright: an in-memory MongoDB, the minimum trusted setup
 * (owner email, one career office with an admin email, one company with a recruiter email),
 * then the web app in dev mode with the test-only sign-in enabled. Nothing else is pre-seeded:
 * the E2E test creates the internship, approval and application through the UI.
 */
import { spawn } from 'node:child_process';
import { CareerOffice, Company, connectDb, syncIndexes, User } from '@ijb/api/database';
import { MongoMemoryServer } from 'mongodb-memory-server';

const PORT = process.env.E2E_PORT ?? '3100';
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

const child = spawn('npx', ['next', 'dev', '--webpack', '--port', PORT], {
  cwd: 'web',
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    NODE_ENV: 'development',
    MONGODB_URI: uri,
    MONGODB_DB: 'ijb_e2e',
    AUTH_URL: `http://localhost:${PORT}`,
    AUTH_SECRET: process.env.AUTH_SECRET || 'e2e-only-secret-not-for-production-use-0123456789',
    ENABLE_TEST_AUTH: 'true',
    INITIAL_OWNER_EMAIL: 'owner.e2e@ijb.test',
    NEXT_DIST_DIR: '.next-e2e',
    AUTH_GOOGLE_ID: '',
    AUTH_GOOGLE_SECRET: '',
  },
});

const shutdown = async () => {
  child.kill();
  await mongo.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
child.on('exit', async (code) => {
  await mongo.stop();
  process.exit(code ?? 0);
});
