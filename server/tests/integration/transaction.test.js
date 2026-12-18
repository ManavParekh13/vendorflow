import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { runInTransaction } from '../../src/utils/transaction.js';

// Harness check for the D-08 helper; not one of the 79 planned case IDs.
describe('runInTransaction', () => {
  const probe = () => mongoose.connection.collection('tx_probe');

  it('commits and returns the callback result', async () => {
    const result = await runInTransaction(async (session) => {
      await probe().insertOne({ n: 1 }, { session });
      return 'done';
    });
    expect(result).toBe('done');
    expect(await probe().countDocuments()).toBe(1);
  });

  it('rolls back every write when the callback throws', async () => {
    await expect(
      runInTransaction(async (session) => {
        await probe().insertOne({ n: 1 }, { session });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await probe().countDocuments()).toBe(0);
  });
});
