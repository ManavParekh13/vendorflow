import mongoose from 'mongoose';
import { beforeAll, afterEach, afterAll, inject } from 'vitest';
import '../src/models/index.js';

beforeAll(async () => {
  await mongoose.connect(inject('mongoUri'), { dbName: 'vendorflow_test' });
  // Build unique indexes before any test so DUPLICATE checks are deterministic.
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
});

// deleteMany, never drop: dropping would also remove the indexes (CR-18).
afterEach(async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(() => mongoose.disconnect());
