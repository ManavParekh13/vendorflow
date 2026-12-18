import { describe, it, expect, vi, afterEach } from 'vitest';
import { ActivityLog, Product, PurchaseOrder, Vendor } from '../../src/models/index.js';
import { istDate } from '../../src/utils/time.js';
import { createProduct, createUser, createVendor, makeApp } from '../fixtures/factories.js';
import { api, draftBody, procurementSetup } from '../fixtures/procurement.js';

const app = makeApp();
const PO = '/api/v1/purchase-orders';

afterEach(() => vi.useRealTimers());

async function createDraft(user, vendor, lines, extra) {
  const res = await api(app, user).post(PO, draftBody(vendor, lines, extra));
  expect(res.status).toBe(201);
  return res.body.data;
}

describe('creating drafts', () => {
  it('PO-06 client-supplied totals or prices are rejected', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const base = draftBody(vendor, [[paper, 1]]);
    for (const extra of [{ totalPaise: 1 }, { subtotalPaise: 1 }, { taxPaise: 1 }]) {
      expect((await api(app, officer).post(PO, { ...base, ...extra })).status).toBe(400);
    }
    const priced = { ...base, items: [{ ...base.items[0], unitPricePaise: 1 }] };
    expect((await api(app, officer).post(PO, priced)).status).toBe(400);
    expect(await PurchaseOrder.countDocuments()).toBe(0);
  });

  it('PO-07 draft snapshots lines, stores server totals, numbers by IST year, and is audited', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T19:00:00Z')); // already 1 Jan 2027 in IST
    const { officer, vendor, paper, pens } = await procurementSetup();
    const po = await createDraft(
      officer,
      vendor,
      [
        [paper, 20],
        [pens, 3],
      ],
      { notes: 'Q1 stock' },
    );

    expect(po).toMatchObject({
      poNumber: 'PO-2027-000001',
      status: 'DRAFT',
      version: 0,
      subtotalPaise: 5_003_003,
      taxPaise: 900_150,
      totalPaise: 5_903_153,
    });
    expect(po.items[0]).toMatchObject({
      productName: 'Paper',
      sku: paper.sku,
      unit: 'piece',
      unitPricePaise: 250_000,
      taxRateBps: 1_800,
      lineSubtotalPaise: 5_000_000,
      lineTaxPaise: 900_000,
      lineTotalPaise: 5_900_000,
      receivedQuantity: 0,
    });
    expect(po.items[1]).toMatchObject({
      lineSubtotalPaise: 3_003,
      lineTaxPaise: 150,
      lineTotalPaise: 3_153,
    });
    expect((await createDraft(officer, vendor, [[paper, 1]])).poNumber).toBe('PO-2027-000002');

    const log = await ActivityLog.findOne({ action: 'PO_CREATED', entityId: po._id }).lean();
    expect(log.metadata).toEqual({ poNumber: 'PO-2027-000001', totalPaise: 5_903_153 });

    const detail = await api(app, officer).get(`${PO}/${po._id}`);
    expect(detail.body.data).toMatchObject({
      version: 0,
      vendor: { name: vendor.name },
      createdBy: { name: officer.name },
    });
    const list = await api(app, officer).get(PO, {
      status: 'DRAFT',
      vendorId: String(vendor._id),
      q: '000002',
    });
    expect(list.body.data.items.map((p) => p.poNumber)).toEqual(['PO-2027-000002']);
  });

  it('PO-08 items empty or more than 100 lines', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    expect((await api(app, officer).post(PO, draftBody(vendor, []))).status).toBe(400);
    const many = draftBody(vendor, [[paper, 1]]);
    many.items = Array.from({ length: 101 }, (_, i) => ({
      productId: `6650f0f0f0f0f0f0f0f0${String(i).padStart(4, '0')}`,
      orderedQuantity: 1,
    }));
    expect((await api(app, officer).post(PO, many)).status).toBe(400);
  });

  it('PO-09 quantities must be integers 1 to 1,000,000', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    for (const q of [0, -1, 1.5, '2', 1_000_001]) {
      expect((await api(app, officer).post(PO, draftBody(vendor, [[paper, q]]))).status).toBe(400);
    }
    expect((await api(app, officer).post(PO, draftBody(vendor, [[paper, 1_000_000]]))).status).toBe(
      201,
    );
  });

  it('PO-11 product of another vendor or inactive (VP-10: archived product cannot join a new PO)', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const foreign = await createProduct({ vendorId: (await createVendor())._id });
    const inactive = await createProduct({ vendorId: vendor._id, isActive: false });
    for (const product of [foreign, inactive]) {
      const res = await api(app, officer).post(
        PO,
        draftBody(vendor, [
          [paper, 1],
          [product, 1],
        ]),
      );
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('PRODUCT_INVALID');
    }
    const draft = await createDraft(officer, vendor, [[paper, 1]]);
    await api(app, officer).patch(`/api/v1/products/${paper._id}/archive`);
    const submit = await api(app, officer).post(`${PO}/${draft._id}/submit`);
    expect(submit.status).toBe(422);
    expect(submit.body.error.code).toBe('PRODUCT_INVALID');
    expect(await PurchaseOrder.countDocuments()).toBe(1);
  });

  it('PO-12 duplicate product lines', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const res = await api(app, officer).post(
      PO,
      draftBody(vendor, [
        [paper, 1],
        [paper, 2],
      ]),
    );
    expect(res.status).toBe(400);
  });

  it('PO-17 expected delivery date: yesterday (IST) 422, today and absent 201', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const yesterday = istDate(new Date(Date.now() - 86_400_000));
    const bad = await api(app, officer).post(
      PO,
      draftBody(vendor, [[paper, 1]], { expectedDeliveryDate: yesterday }),
    );
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('INVALID_DELIVERY_DATE');
    await createDraft(officer, vendor, [[paper, 1]], { expectedDeliveryDate: istDate() });
    await createDraft(officer, vendor, [[paper, 1]]);
    expect(
      (
        await api(app, officer).post(
          PO,
          draftBody(vendor, [[paper, 1]], { expectedDeliveryDate: '2026-02-30' }),
        )
      ).status,
    ).toBe(400);
  });
});

describe('archived vendors and draft editing', () => {
  it('PO-10 archived vendor at create, edit and submit gives 422 VENDOR_ARCHIVED', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const draft = await createDraft(officer, vendor, [[paper, 1]]);
    await Vendor.updateOne({ _id: vendor._id }, { status: 'ARCHIVED' });
    const calls = [
      api(app, officer).post(PO, draftBody(vendor, [[paper, 1]])),
      api(app, officer).patch(`${PO}/${draft._id}`, { version: 0, notes: 'x' }),
      api(app, officer).post(`${PO}/${draft._id}/submit`),
    ];
    for (const res of await Promise.all(calls)) {
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VENDOR_ARCHIVED');
    }
  });

  it('PO-13 edit: creator replaces items or notes; admin edits; another officer gets 403', async () => {
    const { officer, vendor, paper, pens } = await procurementSetup();
    const admin = await createUser({ role: 'ADMIN' });
    const draft = await createDraft(officer, vendor, [[paper, 1]]);

    await Product.updateOne({ _id: pens._id }, { unitPricePaise: 2_000 });
    const replaced = await api(app, officer).patch(`${PO}/${draft._id}`, {
      version: 0,
      items: [{ productId: String(pens._id), orderedQuantity: 5 }],
    });
    expect(replaced.status).toBe(200);
    expect(replaced.body.data).toMatchObject({
      version: 1,
      subtotalPaise: 10_000,
      taxPaise: 500,
      totalPaise: 10_500,
    });
    expect(replaced.body.data.items).toHaveLength(1);
    expect(replaced.body.data.items[0]).toMatchObject({
      productName: 'Pens',
      unitPricePaise: 2_000,
    });

    const notes = await api(app, officer).patch(`${PO}/${draft._id}`, {
      version: 1,
      notes: 'urgent',
    });
    expect(notes.body.data).toMatchObject({ version: 2, notes: 'urgent', totalPaise: 10_500 });
    expect(notes.body.data.items[0].orderedQuantity).toBe(5);

    expect(
      (await api(app, admin).patch(`${PO}/${draft._id}`, { version: 2, notes: 'by admin' })).status,
    ).toBe(200);
    const other = await createUser();
    const denied = await api(app, other).patch(`${PO}/${draft._id}`, { version: 3, notes: 'nope' });
    expect(denied.status).toBe(403);
    expect(await ActivityLog.countDocuments({ action: 'PO_UPDATED' })).toBe(3);
  });

  it('PO-14 stale version 409, missing version 400, non-draft 409 INVALID_TRANSITION', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const draft = await createDraft(officer, vendor, [[paper, 1]]);
    await api(app, officer).patch(`${PO}/${draft._id}`, { version: 0, notes: 'first' });
    const stale = await api(app, officer).patch(`${PO}/${draft._id}`, {
      version: 0,
      notes: 'second',
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('STALE_VERSION');
    expect((await PurchaseOrder.findById(draft._id)).notes).toBe('first');
    expect((await api(app, officer).patch(`${PO}/${draft._id}`, { notes: 'x' })).status).toBe(400);

    await api(app, officer).post(`${PO}/${draft._id}/submit`);
    const locked = await api(app, officer).patch(`${PO}/${draft._id}`, {
      version: 1,
      notes: 'late',
    });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('PO-15 price and tax changes never re-price a PO, before or after submit', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const draft = await createDraft(officer, vendor, [[paper, 2]]);
    const snapshot = (await PurchaseOrder.findById(draft._id).lean()).items;
    await api(app, officer).patch(`/api/v1/products/${paper._id}`, {
      unitPricePaise: 999_999,
      taxRateBps: 2_800,
    });
    expect((await api(app, officer).post(`${PO}/${draft._id}/submit`)).status).toBe(200);
    await api(app, officer).patch(`/api/v1/products/${paper._id}`, {
      unitPricePaise: 1,
      taxRateBps: 0,
    });
    const after = await PurchaseOrder.findById(draft._id).lean();
    expect(after.items).toEqual(snapshot);
    expect(after.totalPaise).toBe(draft.totalPaise);
  });
});

describe('submit and cancel', () => {
  it('PO-16 who may submit/cancel; terminal POs; concurrent submits; concurrent creates', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const admin = await createUser({ role: 'ADMIN' });
    const other = await createUser();

    const a = await createDraft(officer, vendor, [[paper, 1]]);
    const b = await createDraft(officer, vendor, [[paper, 1]]);
    const c = await createDraft(officer, vendor, [[paper, 1]]);
    expect((await api(app, officer).post(`${PO}/${a._id}/submit`)).status).toBe(200);
    expect((await api(app, admin).post(`${PO}/${b._id}/cancel`)).status).toBe(200);
    expect((await api(app, other).post(`${PO}/${c._id}/submit`)).status).toBe(403);
    expect((await api(app, other).post(`${PO}/${c._id}/cancel`)).status).toBe(403);
    for (const [po, action] of [
      [a, 'submit'],
      [a, 'cancel'],
      [b, 'submit'],
      [b, 'cancel'],
    ]) {
      const res = await api(app, officer).post(`${PO}/${po._id}/${action}`);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('INVALID_TRANSITION');
    }

    const racing = await Promise.all(
      [1, 2, 3].map(() => api(app, officer).post(`${PO}/${c._id}/submit`)),
    );
    expect(racing.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await ActivityLog.countDocuments({ action: 'PO_SUBMITTED', entityId: c._id })).toBe(1);

    await PurchaseOrder.deleteMany({});
    const created = await Promise.all(
      Array.from({ length: 5 }, () => api(app, officer).post(PO, draftBody(vendor, [[paper, 1]]))),
    );
    expect(created.every((r) => r.status === 201)).toBe(true);
    const seqs = created.map((r) => Number(r.body.data.poNumber.slice(-6))).sort((x, y) => x - y);
    expect(new Set(seqs).size).toBe(5);
    expect(seqs.at(-1) - seqs[0]).toBe(4);
  });

  it('approvers cannot create purchase orders (part of APR-05)', async () => {
    const { vendor, paper } = await procurementSetup();
    const approver = await createUser({ role: 'APPROVER' });
    expect((await api(app, approver).post(PO, draftBody(vendor, [[paper, 1]]))).status).toBe(403);
    expect((await api(app, approver).get(PO)).status).toBe(200);
  });
});
