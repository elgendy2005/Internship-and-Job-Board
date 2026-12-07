import { randomBytes } from 'node:crypto';
import { connectDb, disconnectDb, syncIndexes } from '@ijb/api/database';
import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach } from 'vitest';

/** Each test file gets its own database. Collections are emptied before every test. */
beforeAll(async () => {
  const uri = process.env.TEST_MONGODB_URI;
  if (!uri) throw new Error('TEST_MONGODB_URI missing (global setup did not run)');
  await connectDb(uri, `ijb_test_${randomBytes(4).toString('hex')}`);
  await syncIndexes();
});

beforeEach(async () => {
  const db = mongoose.connection.db!;
  const collections = await db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.db?.dropDatabase();
  await disconnectDb();
});
