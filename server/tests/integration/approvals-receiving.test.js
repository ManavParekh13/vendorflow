import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ActivityLog, Product, PurchaseOrder, Vendor } from '../../src/models/index.js';
import { createUser, makeApp } from '../fixtures/factories.js';
import { api, draftBody, procurementSetup } from '../fixtures/procurement.js';

const app = makeApp();
const PO = '/api/v1/purchase-orders';

afterEach(() => vi.restoreAllMocks());

async function pending(creator, vendor, lines) {
  const res = await api(app, creator).post(PO, draftBody(vendor, lines));
  expect(res.status).toBe(201);
  expect((await api(app, creator).post(`${PO}/${res.body.data._id}/submit`)).status).toBe(200);
  return res.body.data._id;
}

async function approved(creator, vendor, lines) {
  const id = await pending(creator, vendor, lines);
  const approver = await createUser({ role: 'APPROVER' });
  expect((await api(app, approver).post(`${PO}/${id}/approve`)).status).toBe(200);
  return id;
}

async function ordered(creator, vendor, lines) {
  const id = await approved(creator, vendor, lines);
  expect((await api(app, creator).post(`${PO}/${id}/order`)).status).toBe(200);
  return id;
}

const receipt = (lines, key = randomUUID()) => ({
  idempotencyKey: key,
  lines: lines.map(([product, quantity]) => ({ productId: String(product._id), quantity })),
});

const stockOf = async (product) => (await Product.findById(product._id)).stockQuantity;

describe('approval policy', () => {
  it('APR-01 an officer who is not the creator approves a total of 4,999,999', async () => {
    const { officer, vendor, paper } = await procurementSetup({
      paper: { unitPricePaise: 4_999_999, taxRateBps: 0 },
    });
    const id = await pending(officer, vendor, [[paper, 1]]);
    const other = await createUser({ role: 'PROCUREMENT_OFFICER' });
    const res = await api(app, other).post(`${PO}/${id}/approve`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('APPROVED');
  });

  it('APR-02 at exactly 5,000,000 (tax-inclusive) only an approver or admin may decide', async () => {
    const { officer, vendor, paper } = await procurementSetup({
      paper: { unitPricePaise: 4_000_000, taxRateBps: 2_500 },
    });
    const id = await pending(officer, vendor, [[paper, 1]]);
    expect((await PurchaseOrder.findById(id)).totalPaise).toBe(5_000_000);
    const other = await createUser({ role: 'PROCUREMENT_OFFICER' });
    for (const [action, body] of [
      ['approve', undefined],
      ['reject', { reason: 'Too expensive' }],
    ]) {
      const res = await api(app, other).post(`${PO}/${id}/${action}`, body);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('APPROVAL_LIMIT_EXCEEDED');
      expect(res.body.error.message).toContain('₹50,000');
    }
    const approver = await createUser({ role: 'APPROVER' });
    expect((await api(app, approver).post(`${PO}/${id}/approve`)).status).toBe(200);
  });

  it('APR-03 a creator can never approve or reject their own PO', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const admin = await createUser({ role: 'ADMIN' });
    for (const creator of [admin, officer]) {
      const id = await pending(creator, vendor, [[paper, 1]]);
      for (const [action, body] of [
        ['approve', undefined],
        ['reject', { reason: 'Not needed' }],
      ]) {
        const res = await api(app, creator).post(`${PO}/${id}/${action}`, body);
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('SELF_APPROVAL');
      }
    }
    expect(await PurchaseOrder.countDocuments({ status: 'PENDING_APPROVAL' })).toBe(2);
  });

  it('APR-04 rejection needs a real reason, which is stored and audited', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await pending(officer, vendor, [[paper, 1]]);
    const approver = await createUser({ role: 'APPROVER' });
    expect((await api(app, approver).post(`${PO}/${id}/reject`, {})).status).toBe(400);
    expect((await api(app, approver).post(`${PO}/${id}/reject`, { reason: '    ' })).status).toBe(
      400,
    );
    const res = await api(app, approver).post(`${PO}/${id}/reject`, { reason: '  Over budget ' });
    expect(res.status).toBe(200);
    const po = await PurchaseOrder.findById(id);
    expect(po).toMatchObject({ status: 'REJECTED', rejectionReason: 'Over budget' });
    expect(po.rejectedBy.equals(approver._id)).toBe(true);
    expect(po.rejectedAt).toBeInstanceOf(Date);
    const log = await ActivityLog.findOne({ action: 'PO_REJECTED', entityId: po._id });
    expect(log.metadata).toMatchObject({ reason: 'Over budget', to: 'REJECTED' });
  });

  it('APR-05 an approver cannot create, order or receive', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const approver = await createUser({ role: 'APPROVER' });
    expect((await api(app, approver).post(PO, draftBody(vendor, [[paper, 1]]))).status).toBe(403);
    const id = await approved(officer, vendor, [[paper, 1]]);
    expect((await api(app, approver).post(`${PO}/${id}/order`)).status).toBe(403);
    await api(app, officer).post(`${PO}/${id}/order`);
    const res = await api(app, approver).post(`${PO}/${id}/receive`, receipt([[paper, 1]]));
    expect(res.status).toBe(403);
    expect(await stockOf(paper)).toBe(25);
  });

  it('APR-06 approve records who and when; a second decision or a concurrent one loses', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const approver = await createUser({ role: 'APPROVER' });
    const id = await pending(officer, vendor, [[paper, 1]]);
    expect((await api(app, approver).post(`${PO}/${id}/approve`)).status).toBe(200);
    const po = await PurchaseOrder.findById(id);
    expect(po.approvedBy.equals(approver._id)).toBe(true);
    expect(po.approvedAt).toBeInstanceOf(Date);
    expect(await ActivityLog.countDocuments({ action: 'PO_APPROVED', entityId: po._id })).toBe(1);
    const again = await api(app, approver).post(`${PO}/${id}/approve`);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_TRANSITION');

    const raced = await pending(officer, vendor, [[paper, 2]]);
    const admin = await createUser({ role: 'ADMIN' });
    const results = await Promise.all([
      api(app, approver).post(`${PO}/${raced}/approve`),
      api(app, admin).post(`${PO}/${raced}/reject`, { reason: 'Duplicate order' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const decided = await ActivityLog.countDocuments({
      entityId: raced,
      action: { $in: ['PO_APPROVED', 'PO_REJECTED'] },
    });
    expect(decided).toBe(1);
  });
});

describe('ordering', () => {
  it('PO-18 an officer orders an APPROVED PO; every other state gives 409; approver gets 403', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await approved(officer, vendor, [[paper, 1]]);
    const res = await api(app, officer).post(`${PO}/${id}/order`);
    expect(res.status).toBe(200);
    const po = await PurchaseOrder.findById(id);
    expect(po.status).toBe('ORDERED');
    expect(po.orderedBy.equals(officer._id)).toBe(true);
    expect(po.orderedAt).toBeInstanceOf(Date);
    expect(await ActivityLog.countDocuments({ action: 'PO_ORDERED', entityId: po._id })).toBe(1);

    const draft = (await api(app, officer).post(PO, draftBody(vendor, [[paper, 1]]))).body.data._id;
    const waiting = await pending(officer, vendor, [[paper, 1]]);
    const rejected = await pending(officer, vendor, [[paper, 1]]);
    const approver = await createUser({ role: 'APPROVER' });
    await api(app, approver).post(`${PO}/${rejected}/reject`, { reason: 'No budget' });
    for (const target of [draft, waiting, rejected, id]) {
      const r = await api(app, officer).post(`${PO}/${target}/order`);
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('INVALID_TRANSITION');
    }
  });

  it('PO-10 (order step) an archived vendor or inactive product blocks ordering', async () => {
    const { officer, vendor, paper, pens } = await procurementSetup();
    const id = await approved(officer, vendor, [[paper, 1]]);
    await Vendor.updateOne({ _id: vendor._id }, { status: 'ARCHIVED' });
    const res = await api(app, officer).post(`${PO}/${id}/order`);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VENDOR_ARCHIVED');

    await Vendor.updateOne({ _id: vendor._id }, { status: 'ACTIVE' });
    const other = await approved(officer, vendor, [[pens, 1]]);
    await Product.updateOne({ _id: pens._id }, { isActive: false });
    const blocked = await api(app, officer).post(`${PO}/${other}/order`);
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe('PRODUCT_INVALID');
    expect((await PurchaseOrder.findById(other)).status).toBe('APPROVED');
  });
});

describe('receiving', () => {
  it('RCV-01 spec example: ordered 100, stock 25, receive 35', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 100]]);
    const res = await api(app, officer).post(`${PO}/${id}/receive`, receipt([[paper, 35]]));
    expect(res.status).toBe(200);
    expect(res.body.data.replayed).toBe(false);
    expect(res.body.data.purchaseOrder.status).toBe('PARTIALLY_RECEIVED');
    const item = res.body.data.purchaseOrder.items[0];
    expect(item.orderedQuantity - item.receivedQuantity).toBe(65);
    expect(await stockOf(paper)).toBe(60);
  });

  it('RCV-02 receiving everything at once gives RECEIVED', async () => {
    const { officer, vendor, paper, pens } = await procurementSetup();
    const id = await ordered(officer, vendor, [
      [paper, 4],
      [pens, 3],
    ]);
    const res = await api(app, officer).post(
      `${PO}/${id}/receive`,
      receipt([
        [pens, 3],
        [paper, 4],
      ]),
    );
    expect(res.status).toBe(200);
    expect(res.body.data.receipt.statusAfter).toBe('RECEIVED');
    expect((await PurchaseOrder.findById(id)).status).toBe('RECEIVED');
  });

  it('RCV-03 / RCV-05 partials add up; only the call that exceeds the order fails', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 10]]);
    const url = `${PO}/${id}/receive`;
    expect((await api(app, officer).post(url, receipt([[paper, 4]]))).status).toBe(200);
    expect((await api(app, officer).post(url, receipt([[paper, 5]]))).status).toBe(200);
    const over = await api(app, officer).post(url, receipt([[paper, 2]]));
    expect(over.status).toBe(422);
    expect(over.body.error.code).toBe('OVER_RECEIPT');
    expect((await api(app, officer).post(url, receipt([[paper, 1]]))).status).toBe(200);
    const po = await PurchaseOrder.findById(id);
    expect(po.status).toBe('RECEIVED');
    expect(po.receipts).toHaveLength(3);
    expect(await stockOf(paper)).toBe(35);
  });

  it('RCV-04 a single receipt above the ordered quantity changes nothing', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 5]]);
    const res = await api(app, officer).post(`${PO}/${id}/receive`, receipt([[paper, 6]]));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('OVER_RECEIPT');
    const po = await PurchaseOrder.findById(id);
    expect(po.status).toBe('ORDERED');
    expect(po.items[0].receivedQuantity).toBe(0);
    expect(await stockOf(paper)).toBe(25);
  });

  it('RCV-06 receiving from APPROVED, RECEIVED or CANCELLED gives 409', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const approvedId = await approved(officer, vendor, [[paper, 1]]);
    const done = await ordered(officer, vendor, [[paper, 1]]);
    await api(app, officer).post(`${PO}/${done}/receive`, receipt([[paper, 1]]));
    const draft = (await api(app, officer).post(PO, draftBody(vendor, [[paper, 1]]))).body.data._id;
    await api(app, officer).post(`${PO}/${draft}/cancel`);
    for (const target of [approvedId, done, draft]) {
      const res = await api(app, officer).post(`${PO}/${target}/receive`, receipt([[paper, 1]]));
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('INVALID_TRANSITION');
    }
    expect(await stockOf(paper)).toBe(26);
  });

  it('RCV-07 / RCV-08 a reused key replays the same lines and refuses different ones', async () => {
    const { officer, vendor, paper, pens } = await procurementSetup();
    const id = await ordered(officer, vendor, [
      [paper, 10],
      [pens, 10],
    ]);
    const url = `${PO}/${id}/receive`;
    const key = randomUUID();
    const first = await api(app, officer).post(
      url,
      receipt(
        [
          [paper, 2],
          [pens, 3],
        ],
        key,
      ),
    );
    expect(first.status).toBe(200);
    const replay = await api(app, officer).post(
      url,
      receipt(
        [
          [pens, 3],
          [paper, 2],
        ],
        key,
      ),
    );
    expect(replay.status).toBe(200);
    expect(replay.body.data.replayed).toBe(true);
    expect(replay.body.data.receipt).toEqual(first.body.data.receipt);

    for (const lines of [
      [[paper, 2]],
      [
        [paper, 2],
        [pens, 4],
      ],
    ]) {
      const res = await api(app, officer).post(url, receipt(lines, key));
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    }
    expect(await stockOf(paper)).toBe(27);
    expect((await PurchaseOrder.findById(id)).receipts).toHaveLength(1);
  });

  it('RCV-09 concurrent receipts for the full remainder: exactly one succeeds', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 10]]);
    const results = await Promise.all(
      [1, 2].map(() => api(app, officer).post(`${PO}/${id}/receive`, receipt([[paper, 10]]))),
    );
    // The loser retries against the committed RECEIVED PO, so the status check fires first.
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409).body.error.code).toBe('INVALID_TRANSITION');
    expect((await PurchaseOrder.findById(id)).items[0].receivedQuantity).toBe(10);
    expect(await stockOf(paper)).toBe(35);
  });

  it('RCV-10 concurrent identical requests with one key increment stock once', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 10]]);
    const body = receipt([[paper, 4]]);
    const results = await Promise.all(
      [1, 2].map(() => api(app, officer).post(`${PO}/${id}/receive`, body)),
    );
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(results.map((r) => r.body.data.replayed).sort()).toEqual([false, true]);
    expect((await PurchaseOrder.findById(id)).receipts).toHaveLength(1);
    expect(await stockOf(paper)).toBe(29);
  });

  it('RCV-11 a failed audit insert rolls back stock, PO and receipt', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 10]]);
    const logsBefore = await ActivityLog.countDocuments();
    vi.spyOn(ActivityLog, 'create').mockRejectedValueOnce(new Error('forced audit failure'));
    const res = await api(app, officer).post(`${PO}/${id}/receive`, receipt([[paper, 4]]));
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    const po = await PurchaseOrder.findById(id);
    expect(po.status).toBe('ORDERED');
    expect(po.items[0].receivedQuantity).toBe(0);
    expect(po.receipts).toHaveLength(0);
    expect(await stockOf(paper)).toBe(25);
    expect(await ActivityLog.countDocuments()).toBe(logsBefore);
  });

  it('RCV-12 receipts are audited; bad lines and keys are refused', async () => {
    const { officer, vendor, paper, pens } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 10]]);
    const url = `${PO}/${id}/receive`;
    const ok = await api(app, officer).post(url, receipt([[paper, 1]]));
    const log = await ActivityLog.findOne({ action: 'PO_RECEIVED', entityId: id });
    expect(log.metadata).toMatchObject({
      idempotencyKey: ok.body.data.receipt.idempotencyKey,
      statusAfter: 'PARTIALLY_RECEIVED',
    });

    const notOnPo = await api(app, officer).post(url, receipt([[pens, 1]]));
    expect(notOnPo.status).toBe(422);
    expect(notOnPo.body.error.code).toBe('PRODUCT_INVALID');
    for (const body of [
      receipt([[paper, 0]]),
      receipt([
        [paper, 1],
        [paper, 1],
      ]),
      { ...receipt([[paper, 1]]), idempotencyKey: 'not-a-uuid' },
    ]) {
      expect((await api(app, officer).post(url, body)).status).toBe(400);
    }
    expect(await stockOf(paper)).toBe(26);
  });

  it('RCV-13 archiving the vendor and product after ordering does not block receiving', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 10]]);
    await Vendor.updateOne({ _id: vendor._id }, { status: 'ARCHIVED' });
    await Product.updateOne({ _id: paper._id }, { isActive: false });
    const res = await api(app, officer).post(`${PO}/${id}/receive`, receipt([[paper, 3]]));
    expect(res.status).toBe(200);
    expect(await stockOf(paper)).toBe(28);
  });

  it('PO-17 (receive step) a passed delivery date does not block receiving', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 2]]);
    // Stored in the field's own YYYY-MM-DD format, as the API writes it.
    await PurchaseOrder.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(id) },
      { $set: { expectedDeliveryDate: '2020-01-01' } },
    );
    const res = await api(app, officer).post(`${PO}/${id}/receive`, receipt([[paper, 2]]));
    expect(res.status).toBe(200);
    expect(res.body.data.purchaseOrder).toMatchObject({
      expectedDeliveryDate: '2020-01-01',
      status: 'RECEIVED',
    });
    expect(await stockOf(paper)).toBe(25 + 2);
  });

  it('stock overflow is refused and rolled back', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = await ordered(officer, vendor, [[paper, 2]]);
    await Product.collection.updateOne(
      { _id: paper._id },
      { $set: { stockQuantity: Number.MAX_SAFE_INTEGER - 1 } },
    );
    const res = await api(app, officer).post(`${PO}/${id}/receive`, receipt([[paper, 2]]));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('AMOUNT_OUT_OF_RANGE');
    const po = await PurchaseOrder.findById(id);
    expect(po.items[0].receivedQuantity).toBe(0);
    expect(po.receipts).toHaveLength(0);
    expect(po.status).toBe('ORDERED');
    expect(await stockOf(paper)).toBe(Number.MAX_SAFE_INTEGER - 1);
    expect(await ActivityLog.countDocuments({ action: 'PO_RECEIVED', entityId: id })).toBe(0);
  });
});
