import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { seed, redact } from '../../scripts/seed.js';
import { User, Vendor, Product } from '../../src/models/index.js';

// Phase 2 seed checks; not among the 79 planned case IDs.
const env = {
  NODE_ENV: 'development',
  MONGODB_URI: 'unused-when-connected',
  SEED_DB_NAME: 'vendorflow_test',
  SEED_ADMIN_PASSWORD: 'admin-password-123',
  SEED_OFFICER_PASSWORD: 'officer-password-123',
  SEED_OFFICER2_PASSWORD: 'officer2-password-123',
  SEED_APPROVER_PASSWORD: 'approver-password-123',
};
const run = (override = {}, confirm = true) => seed({ env: { ...env, ...override }, confirm });

const documentCount = async () =>
  (await User.countDocuments()) +
  (await Vendor.countDocuments()) +
  (await Product.countDocuments());

describe('seed safeguards (nothing is written on refusal)', () => {
  it.each([
    ['NODE_ENV=production', { NODE_ENV: 'production' }, true, /NODE_ENV is production/],
    ['no --confirm', {}, false, /pass --confirm/],
    ['missing password', { SEED_APPROVER_PASSWORD: undefined }, true, /SEED_APPROVER_PASSWORD/],
    ['short password', { SEED_ADMIN_PASSWORD: 'short' }, true, /SEED_ADMIN_PASSWORD/],
    ['missing SEED_DB_NAME', { SEED_DB_NAME: undefined }, true, /SEED_DB_NAME/],
    [
      'database name mismatch',
      { SEED_DB_NAME: 'vendorflow_dev' },
      true,
      /"vendorflow_test" does not match SEED_DB_NAME "vendorflow_dev"/,
    ],
  ])('refuses: %s', async (_name, override, confirm, message) => {
    await expect(run(override, confirm)).rejects.toThrow(message);
    expect(await documentCount()).toBe(0);
  });

  it('refuses when a seed identity belongs to a non-demo record, and writes nothing', async () => {
    await User.create({
      name: 'Real Person',
      email: 'officer@vendorflow.example',
      passwordHash: 'x',
      role: 'ADMIN',
      status: 'ACTIVE',
    });
    const before = await documentCount();
    await expect(run()).rejects.toThrow(/user officer@vendorflow.example is not a demo account/);
    expect(await documentCount()).toBe(before);
    expect((await User.findOne({ email: 'officer@vendorflow.example' })).role).toBe('ADMIN');
  });

  it('refuses when a seed vendor code was created by someone else', async () => {
    await Vendor.create({
      vendorCode: 'VEN-001',
      name: 'Other',
      companyName: 'Other Co',
      email: 'o@other.example',
      phone: '1',
      address: { line1: 'a', city: 'b', state: 'c', postalCode: '1', country: 'India' },
      createdBy: new mongoose.Types.ObjectId(),
    });
    await expect(run()).rejects.toThrow(/vendor VEN-001 was not created by the seed/);
    expect(await User.countDocuments()).toBe(0);
  });
});

describe('seed output', () => {
  it('removes credentials from connection strings in messages', () => {
    expect(
      redact(
        'failed: mongodb+srv://app:p%40ss@cluster0.x.mongodb.net/vendorflow_dev and mongodb://u:p@h:1/db',
      ),
    ).toBe(
      'failed: mongodb+srv://<credentials>@cluster0.x.mongodb.net/vendorflow_dev and mongodb://<credentials>@h:1/db',
    );
  });
});

describe('seed data and reruns', () => {
  it('creates the synthetic dataset', { timeout: 30_000 }, async () => {
    const result = await run();
    expect(result).toEqual({
      created: { users: 4, vendors: 8, products: 24 },
      present: { users: 4, vendors: 8, products: 24 },
    });

    const users = await User.find().lean();
    expect(users.map((u) => u.role).sort()).toEqual([
      'ADMIN',
      'APPROVER',
      'PROCUREMENT_OFFICER',
      'PROCUREMENT_OFFICER',
    ]);
    expect(users.every((u) => u.status === 'ACTIVE' && u.isDemoAccount)).toBe(true);
    expect(users.every((u) => u.email.endsWith('.example'))).toBe(true);

    const archived = await Vendor.find({ status: 'ARCHIVED' });
    expect(archived.length).toBeGreaterThanOrEqual(1);
    expect(
      await Product.countDocuments({ vendorId: { $in: archived.map((v) => v._id) } }),
    ).toBeGreaterThan(0);
    expect(await Product.countDocuments({ isActive: false })).toBeGreaterThanOrEqual(1);
    const lowStock = await Product.countDocuments({
      $expr: { $lte: ['$stockQuantity', '$reorderLevel'] },
    });
    expect(lowStock).toBeGreaterThanOrEqual(3);
    expect((await Product.distinct('taxRateBps')).sort((a, b) => a - b)).toEqual([
      0, 500, 1_200, 1_800, 2_800,
    ]);
  });

  it(
    'a rerun creates nothing and preserves stock, vendor links and account state',
    { timeout: 30_000 },
    async () => {
      await run();
      const officer = await User.findOne({ email: 'officer@vendorflow.example' }).select(
        '+passwordHash',
      );
      const paper = await Product.findOne({ sku: 'PAP-A4-500' });

      // Simulate later use: received stock, an admin deactivating and re-roling a demo user.
      await Product.updateOne({ _id: paper._id }, { $inc: { stockQuantity: 35 } });
      await User.updateOne({ _id: officer._id }, { status: 'DEACTIVATED', role: 'APPROVER' });

      const result = await run({ SEED_OFFICER_PASSWORD: 'a-different-password-9' });
      expect(result).toEqual({
        created: { users: 0, vendors: 0, products: 0 },
        present: { users: 4, vendors: 8, products: 24 },
      });

      const officerAfter = await User.findById(officer._id).select('+passwordHash');
      expect(officerAfter.status).toBe('DEACTIVATED');
      expect(officerAfter.role).toBe('APPROVER');
      expect(officerAfter.passwordHash).toBe(officer.passwordHash);

      const paperAfter = await Product.findById(paper._id);
      expect(paperAfter.stockQuantity).toBe(paper.stockQuantity + 35);
      expect(paperAfter.vendorId.equals(paper.vendorId)).toBe(true);
      expect(await documentCount()).toBe(36);
    },
  );

  it('fills in only what is missing after a partial seed', { timeout: 30_000 }, async () => {
    await run();
    await Product.deleteOne({ sku: 'SDA-CAN-24' });
    const result = await run();
    expect(result.created).toEqual({ users: 0, vendors: 0, products: 1 });
    expect(result.present).toEqual({ users: 4, vendors: 8, products: 24 });
  });
});
