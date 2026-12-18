import mongoose from 'mongoose';
import { ConfigError } from '../utils/errors.js';

export const connectDb = (uri) => mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });

// Transactions need a replica set (or mongos); never fall back to non-transactional writes (D-08).
export async function assertReplicaSet(db = mongoose.connection.db) {
  const hello = await db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') {
    throw new ConfigError('MongoDB must be a replica set to support transactions');
  }
}

export async function isDbUp() {
  if (mongoose.connection.readyState !== 1) return false;
  try {
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}
