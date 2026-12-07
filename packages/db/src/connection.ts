import mongoose from 'mongoose';

/**
 * A single cached connection per process. It survives Next.js hot reloads in dev
 * because the cache lives on globalThis.
 */
type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
const g = globalThis as unknown as { __ijbMongoose?: Cache };
const cache: Cache = (g.__ijbMongoose ??= { conn: null, promise: null });

mongoose.set('strictQuery', true);

export async function connectDb(uri = process.env.MONGODB_URI, dbName = process.env.MONGODB_DB): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!uri) throw new Error('MONGODB_URI is not set. Copy .env.example to .env and configure it.');
  cache.promise ??= mongoose.connect(uri, {
    dbName: dbName || undefined,
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10_000,
    autoIndex: true,
  });
  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
  return cache.conn;
}

export async function disconnectDb(): Promise<void> {
  if (cache.conn) await mongoose.disconnect();
  cache.conn = null;
  cache.promise = null;
}

/** Build every index now (used by tests, the seed scripts and deploy). */
export async function syncIndexes(): Promise<void> {
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

export function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;
}

export const isObjectId = (id: unknown): id is string => typeof id === 'string' && mongoose.isObjectIdOrHexString(id);
