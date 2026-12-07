import { Resolver } from 'node:dns/promises';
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
  cache.promise ??= resolveSrvWithCustomDns(uri).then((target) =>
    mongoose.connect(target, {
      dbName: dbName || undefined,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
      autoIndex: true,
    }),
  );
  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
  return cache.conn;
}

const SRV_URI = /^mongodb\+srv:\/\/(?:([^@/]*)@)?([^/?,:]+)(\/[^?]*)?(?:\?(.*))?$/;
/** The only options a seedlist TXT record may carry (MongoDB "Initial DNS Seedlist Discovery" spec). */
const TXT_OPTIONS = new Set(['authSource', 'replicaSet', 'loadBalanced']);

/**
 * Optional escape hatch for machines whose system resolver cannot answer SRV queries
 * (Node then reports `querySrv ECONNREFUSED` for mongodb+srv:// URIs). With
 * MONGODB_DNS_SERVERS=8.8.8.8,1.1.1.1 the SRV and TXT records are looked up through a
 * private resolver using those servers, and a standard mongodb:// seedlist URI is
 * returned. No process-wide DNS setting is changed. When the variable is unset, or the
 * URI is not mongodb+srv, the URI is returned unchanged and the driver resolves it.
 */
export async function resolveSrvWithCustomDns(uri: string, raw = process.env.MONGODB_DNS_SERVERS): Promise<string> {
  const servers = (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const m = SRV_URI.exec(uri);
  const host = m?.[2];
  if (servers.length === 0 || !m || !host) return uri;
  const [, credentials, , path, query] = m;

  const resolver = new Resolver({ timeout: 5_000, tries: 2 });
  resolver.setServers(servers);
  const [srv, txt] = await Promise.all([
    resolver.resolveSrv(`_mongodb._tcp.${host}`),
    resolver.resolveTxt(host).catch(() => [] as string[][]),
  ]);

  // Same safety rule the driver applies: every target must sit under the SRV host's parent domain.
  const parent = host.split('.').slice(1).join('.').toLowerCase();
  const hosts = srv.map((r) => {
    const name = r.name.replace(/\.$/, '').toLowerCase();
    if (!name.endsWith(`.${parent}`)) throw new Error('SRV record points outside the cluster domain.');
    return `${name}:${r.port}`;
  });
  if (hosts.length === 0) throw new Error('SRV lookup returned no hosts.');

  const params = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(txt.map((chunks) => chunks.join('')).join('&'))) {
    if (TXT_OPTIONS.has(key)) params.set(key, value);
  }
  for (const [key, value] of new URLSearchParams(query ?? '')) params.set(key, value);
  if (!params.has('tls') && !params.has('ssl')) params.set('tls', 'true');

  return `mongodb://${credentials ? `${credentials}@` : ''}${hosts.join(',')}${path || '/'}?${params.toString()}`;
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
