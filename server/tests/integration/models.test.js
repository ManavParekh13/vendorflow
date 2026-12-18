import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import {
  User,
  Vendor,
  Product,
  PurchaseOrder,
  ActivityLog,
  Counter,
} from '../../src/models/index.js';

// Model-level checks for Phase 2; not among the 79 planned case IDs.
const id = () => new mongoose.Types.ObjectId();

// Sorted paths of validation errors; [] when the document is valid.
const errorPaths = async (doc) => {
  const err = await doc.validate().catch((e) => e);
  return Object.keys(err?.errors ?? {}).sort();
};

const vendorDoc = (o = {}) => ({
  vendorCode: 'ven-1',
  name: 'Vendor',
  companyName: 'Vendor Pvt Ltd',
  email: 'V@Vendor.example',
  phone: '+91 90000 00000',
  category: 'Office',
  address: { line1: 'a', city: 'b', state: 'c', postalCode: '1', country: 'India' },
  createdBy: id(),
  ...o,
});

const productDoc = (o = {}) => ({
  sku: 'sku-1',
  name: 'Paper',
  category: 'Stationery',
  vendorId: id(),
  unitPricePaise: 32_000,
  taxRateBps: 1_200,
  unit: 'ream',
  ...o,
});

const item = (o = {}) => ({
  productId: id(),
  productName: 'Paper',
  sku: 'SKU-1',
  unit: 'ream',
  orderedQuantity: 2,
  unitPricePaise: 100,
  taxRateBps: 1_800,
  lineSubtotalPaise: 200,
  lineTaxPaise: 36,
  lineTotalPaise: 236,
  ...o,
});

const poDoc = (o = {}) => ({
  poNumber: 'PO-2026-000001',
  vendorId: id(),
  items: [item()],
  subtotalPaise: 200,
  taxPaise: 36,
  totalPaise: 236,
  createdBy: id(),
  ...o,
});

const user = (o = {}) => ({
  name: 'A',
  email: ' Mixed@Case.Example ',
  passwordHash: 'hash',
  role: 'ADMIN',
  ...o,
});

describe('models', () => {
  it('User: email normalized and unique, status defaults to PENDING, hash never exposed', async () => {
    const created = await User.create(user());
    expect(created.email).toBe('mixed@case.example');
    expect(created.status).toBe('PENDING');
    expect(created.toJSON()).not.toHaveProperty('passwordHash');
    expect(await User.findById(created._id).lean()).not.toHaveProperty('passwordHash');
    await expect(User.create(user({ email: 'MIXED@case.example' }))).rejects.toMatchObject({
      code: 11000,
    });
  });

  it('User: rejects unknown role and status', async () => {
    await expect(User.create(user({ role: 'ROOT' }))).rejects.toThrow(/role/);
    await expect(User.create(user({ status: 'BANNED' }))).rejects.toThrow(/status/);
  });

  it('Vendor: code uppercased, pattern-checked and unique', async () => {
    const v = await Vendor.create(vendorDoc());
    expect(v.vendorCode).toBe('VEN-1');
    expect(v.status).toBe('ACTIVE');
    await expect(Vendor.create(vendorDoc({ vendorCode: 'VEN-1' }))).rejects.toMatchObject({
      code: 11000,
    });
    await expect(Vendor.create(vendorDoc({ vendorCode: 'bad code!' }))).rejects.toThrow(
      /vendorCode/,
    );
  });

  it('Product: vendorId is immutable, money must be a safe integer within limits', async () => {
    const p = await Product.create(productDoc());
    expect(p.sku).toBe('SKU-1');
    expect(p.stockQuantity).toBe(0);

    const original = p.vendorId;
    p.vendorId = id();
    await p.save();
    expect((await Product.findById(p._id)).vendorId.equals(original)).toBe(true);
    await Product.updateOne({ _id: p._id }, { $set: { vendorId: id() } });
    await Product.findOneAndUpdate({ _id: p._id }, { vendorId: id() });
    expect((await Product.findById(p._id)).vendorId.equals(original)).toBe(true);

    await expect(Product.create(productDoc({ sku: 'sku-1' }))).rejects.toMatchObject({
      code: 11000,
    });

    await expect(Product.create(productDoc({ sku: 'S-2', unitPricePaise: 1.5 }))).rejects.toThrow(
      /safe integer/,
    );
    await expect(
      Product.create(productDoc({ sku: 'S-3', unitPricePaise: 1_000_000_001 })),
    ).rejects.toThrow(/unitPricePaise/);
    await expect(Product.create(productDoc({ sku: 'S-4', taxRateBps: 10_001 }))).rejects.toThrow(
      /taxRateBps/,
    );
    await expect(Product.create(productDoc({ sku: 'S-5', stockQuantity: -1 }))).rejects.toThrow(
      /stockQuantity/,
    );
  });

  it('PurchaseOrder: exposes version, validates lines, unique poNumber', async () => {
    const po = await PurchaseOrder.create(poDoc());
    expect(po.status).toBe('DRAFT');
    const json = po.toJSON();
    expect(json.version).toBe(0);
    expect(json).not.toHaveProperty('__v');

    await expect(PurchaseOrder.create(poDoc())).rejects.toMatchObject({ code: 11000 });
    await expect(
      PurchaseOrder.create(poDoc({ poNumber: 'PO-2026-000002', items: [] })),
    ).rejects.toThrow(/1-100 lines/);
    const dup = id();
    await expect(
      PurchaseOrder.create(
        poDoc({
          poNumber: 'PO-2026-000003',
          items: [item({ productId: dup }), item({ productId: dup })],
        }),
      ),
    ).rejects.toThrow(/unique/);
    await expect(
      PurchaseOrder.create(poDoc({ poNumber: 'PO-2026-000004', totalPaise: 2 ** 53 })),
    ).rejects.toThrow(/safe integer/);
    await expect(PurchaseOrder.create(poDoc({ poNumber: 'PO-26-1' }))).rejects.toThrow(/poNumber/);
  });

  it('declares the indexes the services rely on', async () => {
    const keys = async (Model) =>
      (await Model.collection.indexes()).map((i) => JSON.stringify(i.key));
    expect(await keys(User)).toContain('{"email":1}');
    expect(await keys(Vendor)).toEqual(
      expect.arrayContaining(['{"vendorCode":1}', '{"status":1}']),
    );
    expect(await keys(Product)).toEqual(
      expect.arrayContaining(['{"sku":1}', '{"vendorId":1}', '{"category":1}']),
    );
    expect(await keys(PurchaseOrder)).toEqual(
      expect.arrayContaining([
        '{"poNumber":1}',
        '{"status":1,"createdAt":-1}',
        '{"vendorId":1,"createdAt":-1}',
      ]),
    );
    expect(await keys(ActivityLog)).toEqual(
      expect.arrayContaining(['{"entityType":1,"entityId":1,"createdAt":-1}', '{"createdAt":-1}']),
    );
  });

  it('reports exactly the required fields of each model', async () => {
    const required = (Model) => errorPaths(new Model({}));
    expect(await required(User)).toEqual(['email', 'name', 'passwordHash', 'role']);
    expect(await required(Vendor)).toEqual([
      'address',
      'companyName',
      'createdBy',
      'email',
      'name',
      'phone',
      'vendorCode',
    ]);
    expect(await errorPaths(new Vendor(vendorDoc({ address: {} })))).toEqual([
      'address.city',
      'address.country',
      'address.line1',
      'address.postalCode',
      'address.state',
    ]);
    expect(await required(Product)).toEqual([
      'category',
      'name',
      'sku',
      'taxRateBps',
      'unit',
      'unitPricePaise',
      'vendorId',
    ]);
    expect(await required(PurchaseOrder)).toEqual([
      'createdBy',
      'items',
      'poNumber',
      'subtotalPaise',
      'taxPaise',
      'totalPaise',
      'vendorId',
    ]);
    expect(await required(ActivityLog)).toEqual(['action', 'actorId', 'entityId', 'entityType']);
  });

  it('rejects invalid enums on vendors, POs and activity logs', async () => {
    expect(await errorPaths(new Vendor(vendorDoc({ status: 'DELETED' })))).toEqual(['status']);
    expect(await errorPaths(new PurchaseOrder(poDoc({ status: 'SHIPPED' })))).toEqual(['status']);
    expect(
      await errorPaths(
        new ActivityLog({ actorId: id(), action: 'x', entityType: 'Invoice', entityId: id() }),
      ),
    ).toEqual(['entityType']);
  });

  it('PO items reject quantities outside 1-1,000,000 and negative or fractional values', async () => {
    const itemErrors = (o) => errorPaths(new PurchaseOrder(poDoc({ items: [item(o)] })));
    expect(await itemErrors({ orderedQuantity: 0 })).toContain('items.0.orderedQuantity');
    expect(await itemErrors({ orderedQuantity: 1_000_001 })).toContain('items.0.orderedQuantity');
    expect(await itemErrors({ orderedQuantity: 1.5 })).toContain('items.0.orderedQuantity');
    expect(await itemErrors({ receivedQuantity: -1 })).toContain('items.0.receivedQuantity');
    expect(await itemErrors({ lineTotalPaise: -236 })).toContain('items.0.lineTotalPaise');
    expect(await itemErrors({ orderedQuantity: 1_000_000 })).toEqual([]);
  });

  // Schema shape only. Idempotent replay and over-receipt are Phase 6 service behaviour.
  it('receipt subdocuments validate required fields, lines and statusAfter', async () => {
    const receipt = (o = {}) => ({
      idempotencyKey: '2f1d7c8e-1b7a-4c1e-9a55-0f8a1d2b3c4d',
      lines: [{ productId: id(), quantity: 5 }],
      statusAfter: 'PARTIALLY_RECEIVED',
      receivedBy: id(),
      receivedAt: new Date(),
      ...o,
    });
    const receiptErrors = (o) => errorPaths(new PurchaseOrder(poDoc({ receipts: [receipt(o)] })));
    const dup = id();

    expect(await receiptErrors()).toEqual([]);
    expect(await receiptErrors({ idempotencyKey: undefined })).toContain(
      'receipts.0.idempotencyKey',
    );
    expect(await receiptErrors({ statusAfter: 'DONE' })).toContain('receipts.0.statusAfter');
    expect(await receiptErrors({ lines: [] })).toContain('receipts.0.lines');
    expect(
      await receiptErrors({
        lines: [
          { productId: dup, quantity: 1 },
          { productId: dup, quantity: 2 },
        ],
      }),
    ).toContain('receipts.0.lines');
    expect(await receiptErrors({ lines: [{ productId: id(), quantity: 0 }] })).toContain(
      'receipts.0.lines.0.quantity',
    );
  });

  it('Counter: ids are unique and concurrent increments never repeat a number', async () => {
    await Counter.create({ _id: 'po-2026' });
    await expect(Counter.create({ _id: 'po-2026' })).rejects.toMatchObject({ code: 11000 });

    const next = () =>
      Counter.findOneAndUpdate(
        { _id: 'po-2027' },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after' },
      );
    const seqs = (await Promise.all(Array.from({ length: 25 }, next))).map((c) => c.seq);
    expect(seqs.sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect(await Counter.countDocuments({ _id: 'po-2027' })).toBe(1);
  });
});
