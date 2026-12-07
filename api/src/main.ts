import { connectDb, syncIndexes } from '@ijb/api/database';
import { createApp } from './app';
import { loadEnv } from './config/env';

const env = loadEnv(); // fail fast on a bad configuration, before anything listens
await connectDb(env.MONGODB_URI, env.MONGODB_DB);
await syncIndexes();
const app = await createApp();
await app.listen(env.API_PORT);
console.log(`API ready on http://localhost:${env.API_PORT}/api  (docs: /api/docs)`);
