import { describe, it, expect } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { ActivityLog, Product, PurchaseOrder, Vendor } from '../../src/models/index.js';
import { lockEligibleVendorAndProducts } from '../../src/services/eligibility.service.js';
import { bearer, createProduct, createUser, createVendor, makeApp } from '../fixtures/factories.js';

const app = makeApp();
const vendorBody = (o = {}) => ({
  vendorCode: 'acme-01',
  name: 'Acme',
  companyName: 'Acme Pvt Ltd',
  email: 'Sales@Acme.example',
  phone: '+91 98765 43210',
  category: 'Office Supplies',
  address: {
    line1: '1 Road',
    city: 'Pune',
    state: 'Maharashtra',
    postalCode: '411001',
    country: 'India',
  },
  ...o,
});
const productBody = (vendorId, o = {}) => ({
  sku: 'pap-a4',
  name: 'A4 Paper',
  category: 'Stationery',
  unit: 'ream',
  unitPricePaise: 32_000,
  taxRateBps: 1_200,
  vendorId: String(vendorId),
  ...o,
});
const as = (user) => ({
  get: (url, query) =>
    request(app)
      .get(url)
      .query(query ?? {})
      .set(bearer(user)),
  post: (url, body) => request(app).post(url).set(bearer(user)).send(body),
  patch: (url, body) => request(app).patch(url).set(bearer(user)).send(body),
});

describe('vendors', () => {
  it('VP-01 officer creates a vendor (audited)', async () => {
    const officer = await createUser();
    const res = await as(officer).post('/api/v1/vendors', vendorBody());
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      vendorCode: 'ACME-01',
      status: 'ACTIVE',
      email: 'sales@acme.example',
    });
    const log = await ActivityLog.findOne({ action: 'VENDOR_CREATED' }).lean();
    expect(String(log.entityId)).toBe(res.body.data._id);
    expect(log.metadata).toEqual({ vendorCode: 'ACME-01', name: 'Acme' });
  });

  it('VP-02 duplicate vendorCode (case-insensitive) gives 409 DUPLICATE', async () => {
    const officer = await createUser();
    await as(officer).post('/api/v1/vendors', vendorBody());
    const res = await as(officer).post('/api/v1/vendors', vendorBody({ vendorCode: 'ACME-01' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });

  it('VP-03 approver cannot create, edit, archive or restore vendors or products', async () => {
    const approver = await createUser({ role: 'APPROVER' });
    const vendor = await createVendor();
    const product = await createProduct({ vendorId: vendor._id });
    const api = as(approver);
    const results = await Promise.all([
      api.post('/api/v1/vendors', vendorBody()),
      api.patch(`/api/v1/vendors/${vendor._id}`, { name: 'X' }),
      api.patch(`/api/v1/vendors/${vendor._id}/archive`),
      api.patch(`/api/v1/vendors/${vendor._id}/restore`),
      api.post('/api/v1/products', productBody(vendor._id)),
      api.patch(`/api/v1/products/${product._id}`, { name: 'X' }),
      api.patch(`/api/v1/products/${product._id}/archive`),
      api.patch(`/api/v1/products/${product._id}/restore`),
    ]);
    expect(results.map((r) => r.status)).toEqual(Array(8).fill(403));
    expect((await api.get('/api/v1/vendors')).status).toBe(200);
  });

  it('VP-04 list: pagination, search (literal), filters, sort; bad limit or filter gives 400', async () => {
    const officer = await createUser();
    for (const [i, name] of ['Alpha Traders', 'Beta Supplies', 'Gamma (Tools)'].entries()) {
      await createVendor({ name, category: i === 0 ? 'Hardware' : 'Office' });
    }
    await createVendor({ name: 'Delta Old', status: 'ARCHIVED' });
    const api = as(officer);

    const page = await api.get('/api/v1/vendors', { page: 2, limit: 3, sort: 'name' });
    expect(page.body.data).toMatchObject({ page: 2, limit: 3, total: 4 });
    expect(page.body.data.items.map((v) => v.name)).toEqual(['Gamma (Tools)']);
    expect(
      (await api.get('/api/v1/vendors', { q: 'beta' })).body.data.items.map((v) => v.name),
    ).toEqual(['Beta Supplies']);
    expect((await api.get('/api/v1/vendors', { q: '(Tools)' })).body.data.total).toBe(1);
    const literal = await api.get('/api/v1/vendors', { q: '(.*' });
    expect(literal.status).toBe(200);
    expect(literal.body.data.total).toBe(0);
    expect((await api.get('/api/v1/vendors', { status: 'ARCHIVED' })).body.data.total).toBe(1);
    expect((await api.get('/api/v1/vendors', { category: 'Hardware' })).body.data.total).toBe(1);
    expect((await api.get('/api/v1/vendors', { limit: 101 })).status).toBe(400);
    expect((await api.get('/api/v1/vendors', { owner: 'x' })).status).toBe(400);
    expect((await api.get('/api/v1/vendors', { sort: 'password' })).status).toBe(400);
  });

  it('VP-05 archive then restore (2 audit logs); archive twice is 409; products untouched', async () => {
    const officer = await createUser();
    const vendor = await createVendor();
    const product = await createProduct({ vendorId: vendor._id });
    const api = as(officer);

    expect((await api.patch(`/api/v1/vendors/${vendor._id}/archive`)).body.data.status).toBe(
      'ARCHIVED',
    );
    const again = await api.patch(`/api/v1/vendors/${vendor._id}/archive`);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_STATE');
    expect((await Product.findById(product._id)).isActive).toBe(true);
    expect((await api.patch(`/api/v1/vendors/${vendor._id}/restore`)).body.data.status).toBe(
      'ACTIVE',
    );
    expect((await api.patch(`/api/v1/vendors/${vendor._id}/restore`)).status).toBe(409);
    const actions = (await ActivityLog.find({ entityId: vendor._id }).sort({ createdAt: 1 })).map(
      (l) => l.action,
    );
    expect(actions).toEqual(['VENDOR_ARCHIVED', 'VENDOR_RESTORED']);
  });

  it('VP-06 malformed id gives 400 INVALID_ID; unknown id gives 404', async () => {
    const api = as(await createUser());
    const bad = await api.get('/api/v1/vendors/not-an-id');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_ID');
    expect((await api.get(`/api/v1/vendors/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
    expect((await api.get(`/api/v1/products/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
  });

  it('vendor update changes details (audited) and rejects vendorCode or status changes', async () => {
    const api = as(await createUser());
    const vendor = await createVendor();
    const res = await api.patch(`/api/v1/vendors/${vendor._id}`, {
      name: 'Renamed',
      category: 'IT',
    });
    expect(res.body.data).toMatchObject({ name: 'Renamed', category: 'IT' });
    expect((await ActivityLog.findOne({ action: 'VENDOR_UPDATED' })).metadata).toEqual({
      fields: ['name', 'category'],
    });
    expect((await api.patch(`/api/v1/vendors/${vendor._id}`, { vendorCode: 'NEW-1' })).status).toBe(
      400,
    );
    expect((await api.patch(`/api/v1/vendors/${vendor._id}`, { status: 'ARCHIVED' })).status).toBe(
      400,
    );
    expect((await api.patch(`/api/v1/vendors/${vendor._id}`, {})).status).toBe(400);
  });
});

describe('products', () => {
  it('VP-07 initial stock: default 0, 25 (in audit), invalid values 400, archived vendor 422', async () => {
    const api = as(await createUser());
    const vendor = await createVendor();
    const none = await api.post('/api/v1/products', productBody(vendor._id));
    expect(none.status).toBe(201);
    expect(none.body.data.stockQuantity).toBe(0);
    const stocked = await api.post(
      '/api/v1/products',
      productBody(vendor._id, { sku: 'P-25', stockQuantity: 25 }),
    );
    expect(stocked.body.data.stockQuantity).toBe(25);
    const log = await ActivityLog.findOne({ entityId: stocked.body.data._id });
    expect(log.metadata).toEqual({ sku: 'P-25', initialStock: 25 });
    for (const stockQuantity of [-1, 1.5, '3']) {
      expect(
        (await api.post('/api/v1/products', productBody(vendor._id, { sku: 'P-X', stockQuantity })))
          .status,
      ).toBe(400);
    }
    const archived = await createVendor({ status: 'ARCHIVED' });
    const res = await api.post('/api/v1/products', productBody(archived._id, { sku: 'P-Y' }));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VENDOR_ARCHIVED');
    const unknown = await api.post(
      '/api/v1/products',
      productBody(new mongoose.Types.ObjectId(), { sku: 'P-Z' }),
    );
    expect(unknown.status).toBe(404);
    expect(await Product.countDocuments({ sku: { $in: ['P-X', 'P-Y', 'P-Z'] } })).toBe(0);
  });

  it('VP-08 duplicate SKU (case-insensitive) gives 409', async () => {
    const api = as(await createUser());
    const vendor = await createVendor();
    await api.post('/api/v1/products', productBody(vendor._id));
    const res = await api.post('/api/v1/products', productBody(vendor._id, { sku: 'PAP-A4' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE');
  });

  it('VP-09 PATCH rejects stockQuantity and vendorId (data unchanged); name and price update with audit', async () => {
    const api = as(await createUser());
    const product = await createProduct({ stockQuantity: 7 });
    const other = await createVendor();
    for (const body of [{ stockQuantity: 100 }, { vendorId: String(other._id) }, { sku: 'NEW' }]) {
      expect((await api.patch(`/api/v1/products/${product._id}`, body)).status).toBe(400);
    }
    const unchanged = await Product.findById(product._id);
    expect(unchanged.stockQuantity).toBe(7);
    expect(unchanged.vendorId.equals(product.vendorId)).toBe(true);
    const ok = await api.patch(`/api/v1/products/${product._id}`, {
      name: 'Renamed',
      unitPricePaise: 12_345,
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({
      name: 'Renamed',
      unitPricePaise: 12_345,
      stockQuantity: 7,
    });
    expect((await ActivityLog.findOne({ action: 'PRODUCT_UPDATED' })).metadata).toEqual({
      fields: ['name', 'unitPricePaise'],
    });
  });

  it('VP-10 archiving a product used by an existing PO keeps the snapshot; product is not orderable', async () => {
    // The "cannot be added to a new PO (422)" half is asserted with the PO API in Phase 5 (PO-11).
    const api = as(await createUser());
    const product = await createProduct({ name: 'Original Name', unitPricePaise: 5_000 });
    const po = await PurchaseOrder.create({
      poNumber: 'PO-2026-000001',
      vendorId: product.vendorId,
      createdBy: new mongoose.Types.ObjectId(),
      items: [
        {
          productId: product._id,
          productName: 'Original Name',
          sku: product.sku,
          unit: 'piece',
          orderedQuantity: 2,
          unitPricePaise: 5_000,
          taxRateBps: 1_800,
          lineSubtotalPaise: 10_000,
          lineTaxPaise: 1_800,
          lineTotalPaise: 11_800,
        },
      ],
      subtotalPaise: 10_000,
      taxPaise: 1_800,
      totalPaise: 11_800,
    });
    await api.patch(`/api/v1/products/${product._id}`, { name: 'New Name', unitPricePaise: 9_999 });
    expect((await api.patch(`/api/v1/products/${product._id}/archive`)).status).toBe(200);
    // BR-14: the archive is audited.
    expect(
      await ActivityLog.countDocuments({ action: 'PRODUCT_ARCHIVED', entityId: product._id }),
    ).toBe(1);
    const after = await PurchaseOrder.findById(po._id).lean();
    expect(after.items[0]).toMatchObject({ productName: 'Original Name', unitPricePaise: 5_000 });
    const detail = await api.get(`/api/v1/products/${product._id}`);
    expect(detail.body.data).toMatchObject({ isActive: false, orderable: false });
  });

  it('VP-11 restore: ok + audit; under archived vendor 422; when active 409; approver 403', async () => {
    const officer = as(await createUser());
    const vendor = await createVendor();
    const product = await createProduct({ vendorId: vendor._id, isActive: false });
    const restored = await officer.patch(`/api/v1/products/${product._id}/restore`);
    expect(restored.status).toBe(200);
    expect(restored.body.data.isActive).toBe(true);
    expect(await ActivityLog.countDocuments({ action: 'PRODUCT_RESTORED' })).toBe(1);
    expect((await officer.patch(`/api/v1/products/${product._id}/restore`)).status).toBe(409);

    await officer.patch(`/api/v1/products/${product._id}/archive`);
    await Vendor.updateOne({ _id: vendor._id }, { status: 'ARCHIVED' });
    const blocked = await officer.patch(`/api/v1/products/${product._id}/restore`);
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe('VENDOR_ARCHIVED');
    expect((await Product.findById(product._id)).isActive).toBe(false);

    const approver = as(await createUser({ role: 'APPROVER' }));
    expect((await approver.patch(`/api/v1/products/${product._id}/restore`)).status).toBe(403);
  });

  it('VP-12 products of an archived vendor: not orderable, not low-stock, still listed with stock', async () => {
    const api = as(await createUser());
    const active = await createVendor();
    const archived = await createVendor({ status: 'ARCHIVED' });
    const low = await createProduct({ vendorId: active._id, stockQuantity: 1, reorderLevel: 5 });
    await createProduct({ vendorId: active._id, stockQuantity: 50, reorderLevel: 5 });
    const hidden = await createProduct({
      vendorId: archived._id,
      stockQuantity: 2,
      reorderLevel: 5,
    });
    await createProduct({
      vendorId: active._id,
      stockQuantity: 0,
      reorderLevel: 5,
      isActive: false,
    });

    const orderable = await api.get('/api/v1/products', { orderable: 'true' });
    expect(orderable.body.data.total).toBe(2);
    expect(orderable.body.data.items.map((p) => p._id)).not.toContain(String(hidden._id));
    const lowStock = await api.get('/api/v1/products/low-stock');
    expect(lowStock.body.data.items.map((p) => p._id)).toEqual([String(low._id)]);
    expect(lowStock.body.data.items[0]).toMatchObject({
      lowStock: true,
      vendor: { status: 'ACTIVE' },
    });
    const all = await api.get('/api/v1/products', { vendorId: String(archived._id) });
    expect(all.body.data.items[0]).toMatchObject({
      stockQuantity: 2,
      orderable: false,
      lowStock: false,
    });
    expect((await api.get('/api/v1/products', { orderable: 'false' })).body.data.total).toBe(2);
    expect(
      (await api.get('/api/v1/products', { q: 'product', limit: 2 })).body.data.items,
    ).toHaveLength(2);
  });

  it('VP-13 eligibility lock serializes against a concurrent archive, in both orders', async () => {
    const api = as(await createUser());
    const vendor = await createVendor();
    const product = await createProduct({ vendorId: vendor._id });

    // Order 1: the lock transaction is open first; the archive must wait for it to commit.
    const session = await mongoose.startSession();
    session.startTransaction();
    await lockEligibleVendorAndProducts(session, vendor._id, [product._id]);
    const events = [];
    const archiving = api.patch(`/api/v1/vendors/${vendor._id}/archive`).then((res) => {
      events.push('archive');
      return res;
    });
    await new Promise((r) => setTimeout(r, 300));
    events.push('commit');
    await session.commitTransaction();
    await session.endSession();
    expect((await archiving).status).toBe(200);
    expect(events).toEqual(['commit', 'archive']);

    // Order 2: the archive commits first; the lock then sees it and refuses.
    const other = await createVendor();
    const otherProduct = await createProduct({ vendorId: other._id });
    await api.patch(`/api/v1/products/${otherProduct._id}/archive`);
    const s2 = await mongoose.startSession();
    await expect(
      s2.withTransaction(() => lockEligibleVendorAndProducts(s2, other._id, [otherProduct._id])),
    ).rejects.toMatchObject({ code: 'PRODUCT_INVALID' });
    await s2.endSession();
    await expect(
      mongoose.connection.transaction((s) =>
        lockEligibleVendorAndProducts(s, vendor._id, [product._id]),
      ),
    ).rejects.toMatchObject({ code: 'VENDOR_ARCHIVED' });
  });
});
