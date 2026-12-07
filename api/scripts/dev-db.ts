/**
 * Local development database without installing MongoDB or Docker.
 * Runs a real mongod (downloaded once by mongodb-memory-server) with data persisted in ./.data/mongo.
 *
 *   npm run db:local        then set MONGODB_URI=mongodb://127.0.0.1:27018/?directConnection=true
 *
 * For shared/production use, point MONGODB_URI at MongoDB Atlas or the Docker Compose service instead.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';

const dbPath = path.resolve('.data/mongo');
mkdirSync(dbPath, { recursive: true });

const server = await MongoMemoryServer.create({
  instance: { port: Number(process.env.DEV_DB_PORT ?? 27018), dbPath, storageEngine: 'wiredTiger', ip: '127.0.0.1' },
});
console.log(`Local MongoDB running at ${server.getUri()}  (data: ${dbPath})`);
console.log('Press Ctrl+C to stop.');

const stop = async () => {
  await server.stop({ doCleanup: false, force: false });
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
