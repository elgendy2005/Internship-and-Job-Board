import { randomBytes } from 'node:crypto';
import { AfterAll, Before, BeforeAll, setDefaultTimeout, setWorldConstructor, World } from '@cucumber/cucumber';
import { connectDb, disconnectDb, syncIndexes } from '@ijb/api/database';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

setDefaultTimeout(60_000);

let server: MongoMemoryServer | null = null;

BeforeAll({ timeout: 180_000 }, async () => {
  server = await MongoMemoryServer.create();
  await connectDb(server.getUri(), `ijb_bdd_${randomBytes(3).toString('hex')}`);
  await syncIndexes();
});

AfterAll(async () => {
  await disconnectDb();
  await server?.stop();
});

/** Each scenario starts from an empty database. */
Before(async () => {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

export class IjbWorld extends World {
  ids: Record<string, string> = {};
   lastError: { code?: string; message: string; fieldErrors?: Record<string, string[]> } | null = null;
  lastResult: unknown = null;
  signedInRole: string | null = null;
}

setWorldConstructor(IjbWorld);
