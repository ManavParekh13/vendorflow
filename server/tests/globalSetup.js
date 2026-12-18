import { MongoMemoryReplSet } from 'mongodb-memory-server';

// A replica set, not a standalone server: transactions require one (D-08, D-21).
export default async function ({ provide }) {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  provide('mongoUri', replSet.getUri());
  return () => replSet.stop();
}
