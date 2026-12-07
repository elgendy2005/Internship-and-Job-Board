import { MongoMemoryReplSet } from 'mongodb-memory-server';

/** One in-memory MongoDB replica set for the whole integration run (supports transactions). */
export default async function setup() {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  process.env.TEST_MONGODB_URI = replSet.getUri();
  return async () => {
    await replSet.stop();
  };
}
