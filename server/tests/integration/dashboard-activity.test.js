import { randomUUID } from 'node:crypto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { PO_STATUSES } from '../../src/constants/enums.js';
import { ActivityLog, PurchaseOrder } from '../../src/models/index.js';
import {
  PASSWORD,
  createProduct,
  createUser,
  createVendor,
  makeApp,
} from '../fixtures/factories.js';
import { api, draftBody, procurementSetup } from '../fixtures/procurement.js';

const app = makeApp();
const PO = '/api/v1/purchase-orders';
const SUMMARY = '/api/v1/dashboard/summary';
const TRENDS = '/api/v1/dashboard/procurement-trends';
const LOGS = '/api/v1/activity-logs';

afterEach(() => vi.useRealTimers());

// Drives one PO through the real API to the requested status.
async function poIn(status, creator, vendor, lines) {
  const res = await api(app, creator).post(PO, draftBody(vendor, lines));
  expect(res.status).toBe(201);
  const id = res.body.data._id;
  const step = async (user, action, body) =>
    expect((await api(app, user).post(`${PO}/${id}/${action}`, body)).status).toBe(200);
  if (status === 'DRAFT') return id;
  if (status === 'CANCELLED') return step(creator, 'cancel').then(() => id);
  await step(creator, 'submit');
  if (status === 'PENDING_APPROVAL') return id;
  const approver = await createUser({ role: 'APPROVER' });
  if (status === 'REJECTED')
    return step(approver, 'reject', { reason: 'Not needed' }).then(() => id);
  await step(approver, 'approve');
  if (status === 'APPROVED') return id;
  await step(creator, 'order');
  return id;
}

const receive = (user, id, lines) =>
  api(app, user).post(`${PO}/${id}/receive`, {
    idempotencyKey: randomUUID(),
    lines: lines.map(([product, quantity]) => ({ productId: String(product._id), quantity })),
  });

describe('dashboard summary', () => {
  it('DSH-01 counts match the fixture: archived vendors and inactive products excluded', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const active = await createVendor({ createdBy: admin._id });
    await createVendor({ createdBy: admin._id });
    const archived = await createVendor({ createdBy: admin._id, status: 'ARCHIVED' });
    const low = await createProduct({ vendorId: active._id, stockQuantity: 5, reorderLevel: 10 });
    await createProduct({ vendorId: active._id, stockQuantity: 50, reorderLevel: 10 });
    await createProduct({
      vendorId: active._id,
      stockQuantity: 0,
      reorderLevel: 10,
      isActive: false,
    });
    await createProduct({ vendorId: archived._id, stockQuantity: 0, reorderLevel: 10 });
    const officer = await createUser({ role: 'PROCUREMENT_OFFICER' });
    await poIn('PENDING_APPROVAL', officer, active, [[low, 1]]);
    await poIn('DRAFT', officer, active, [[low, 2]]);

    for (const role of ['ADMIN', 'PROCUREMENT_OFFICER', 'APPROVER']) {
      const res = await api(app, await createUser({ role })).get(SUMMARY);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        activeVendors: 2,
        orderableProducts: 2,
        lowStockCount: 1,
        pendingApprovals: 1,
      });
      expect(res.body.data.statusBreakdown).toEqual({
        ...Object.fromEntries(PO_STATUSES.map((s) => [s, 0])),
        DRAFT: 1,
        PENDING_APPROVAL: 1,
      });
    }
    expect((await request(app).get(SUMMARY)).status).toBe(401);
    expect((await api(app, admin).get(SUMMARY, { from: '2026-01-01' })).status).toBe(400);
  });

  it('DSH-02 committed and received values follow §9a exactly', async () => {
    // pens: 1,000 paise at 12.34% so per-line tax and pro-rating both round.
    const { officer, vendor, paper, pens } = await procurementSetup({
      pens: { unitPricePaise: 1_000, taxRateBps: 1_234 },
    });
    // Not committed: totals 295,000 / 590,000 / 1,180,000 / 1,475,000.
    await poIn('DRAFT', officer, vendor, [[paper, 1]]);
    await poIn('PENDING_APPROVAL', officer, vendor, [[paper, 2]]);
    await poIn('REJECTED', officer, vendor, [[paper, 4]]);
    await poIn('CANCELLED', officer, vendor, [[paper, 5]]);
    // Committed: 1 pen = 1,000 + 123 = 1,123; 2 pens = 2,000 + 247 = 2,247.
    await poIn('APPROVED', officer, vendor, [[pens, 1]]);
    await poIn('ORDERED', officer, vendor, [[pens, 2]]);
    // 3 pens = 3,000 + 370 = 3,370; 2 of 3 received = 2,246.67 -> 2,247 (half-up, not truncated).
    const partial = await poIn('ORDERED', officer, vendor, [[pens, 3]]);
    expect((await receive(officer, partial, [[pens, 2]])).body.data.purchaseOrder.status).toBe(
      'PARTIALLY_RECEIVED',
    );
    // 1 paper (295,000) + 7 pens (7,000 + 864 = 7,864) = 302,864, received in odd steps.
    const full = await poIn('ORDERED', officer, vendor, [
      [paper, 1],
      [pens, 7],
    ]);
    await receive(officer, full, [[pens, 3]]);
    const done = await receive(officer, full, [
      [paper, 1],
      [pens, 4],
    ]);
    expect(done.body.data.purchaseOrder).toMatchObject({ status: 'RECEIVED', totalPaise: 302_864 });

    const { data } = (await api(app, officer).get(SUMMARY)).body;
    expect(data.committedValuePaise).toBe(1_123 + 2_247 + 3_370 + 302_864);
    expect(data.receivedValuePaise).toBe(2_247 + 302_864);
    expect(Object.values(data.statusBreakdown).reduce((a, b) => a + b)).toBe(8);
    expect(data.statusBreakdown).toMatchObject({ PARTIALLY_RECEIVED: 1, RECEIVED: 1, ORDERED: 1 });
    expect(JSON.stringify(data)).not.toMatch(/spend|paid|expenditure/i);
  });

  it('DSH-04 recent POs are the latest 5 by creation, any status; an empty DB gives zeros', async () => {
    const viewer = await createUser({ role: 'APPROVER' });
    const empty = await api(app, viewer).get(SUMMARY);
    expect(empty.status).toBe(200);
    expect(empty.body.data).toEqual({
      activeVendors: 0,
      orderableProducts: 0,
      lowStockCount: 0,
      pendingApprovals: 0,
      committedValuePaise: 0,
      receivedValuePaise: 0,
      statusBreakdown: Object.fromEntries(PO_STATUSES.map((s) => [s, 0])),
      recentPurchaseOrders: [],
      recentActivity: [],
    });
    const trends = await api(app, viewer).get(TRENDS);
    expect(trends.status).toBe(200);
    expect(trends.body.data).toHaveLength(6);
    expect(trends.body.data.every((m) => m.committedValuePaise === 0 && m.poCount === 0)).toBe(
      true,
    );

    const { officer, vendor, paper } = await procurementSetup();
    const ids = [];
    for (let i = 0; i < 5; i += 1) ids.push(await poIn('DRAFT', officer, vendor, [[paper, 1]]));
    ids.push(await poIn('CANCELLED', officer, vendor, [[paper, 1]]));
    const { data } = (await api(app, viewer).get(SUMMARY)).body;
    expect(data.recentPurchaseOrders.map((p) => p._id)).toEqual(ids.slice(1).reverse());
    expect(data.recentPurchaseOrders[0]).toMatchObject({
      status: 'CANCELLED',
      vendorId: { vendorCode: vendor.vendorCode },
      createdBy: { name: officer.name, role: 'PROCUREMENT_OFFICER' },
    });
    expect(data.recentPurchaseOrders[0].items).toBeUndefined();
    expect(data.recentActivity).toHaveLength(5);
    expect(data.recentActivity[0].action).toBe('PO_CANCELLED');
  });
});

describe('procurement trends', () => {
  it('DSH-03 months are IST calendar months by approvedAt; the window is the last 6', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const at = async (instant) => {
      const id = await poIn('APPROVED', officer, vendor, [[paper, 1]]);
      await PurchaseOrder.updateOne({ _id: id }, { approvedAt: new Date(instant) });
    };
    await at('2026-11-30T19:00:00Z'); // 1 Dec 00:30 IST
    await at('2026-11-30T18:29:59Z'); // 30 Nov 23:59:59 IST
    await at('2026-06-30T18:29:59Z'); // 30 Jun IST: outside Jul-Dec
    const rejected = await poIn('REJECTED', officer, vendor, [[paper, 1]]);
    await PurchaseOrder.updateOne(
      { _id: rejected },
      { approvedAt: new Date('2026-12-10T00:00:00Z') },
    );

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T19:00:00Z')); // 1 Jan 2027 IST
    const next = (await api(app, officer).get(TRENDS)).body.data;
    vi.setSystemTime(new Date('2026-12-18T06:00:00Z'));
    const res = await api(app, officer).get(TRENDS);
    vi.useRealTimers();

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      { month: '2026-07', committedValuePaise: 0, poCount: 0 },
      { month: '2026-08', committedValuePaise: 0, poCount: 0 },
      { month: '2026-09', committedValuePaise: 0, poCount: 0 },
      { month: '2026-10', committedValuePaise: 0, poCount: 0 },
      { month: '2026-11', committedValuePaise: 295_000, poCount: 1 },
      { month: '2026-12', committedValuePaise: 295_000, poCount: 1 },
    ]);
    expect(next.map((m) => m.month)).toEqual([
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
    ]);
  });
});

describe('activity log', () => {
  it('ACT-01 every role reads it newest first, filtered and paginated; unknown filters give 400', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const { officer, vendor, paper } = await procurementSetup();
    const poId = await poIn('PENDING_APPROVAL', officer, vendor, [[paper, 1]]);
    const body = { name: 'Lee', email: 'lee@test.example', password: PASSWORD, role: 'APPROVER' };
    expect((await api(app, admin).post('/api/v1/users', body)).status).toBe(201);

    for (const role of ['ADMIN', 'PROCUREMENT_OFFICER', 'APPROVER']) {
      const res = await api(app, await createUser({ role })).get(LOGS);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ page: 1, limit: 20, total: 3 });
      expect(res.body.data.items.map((l) => l.action)).toEqual([
        'USER_CREATED',
        'PO_SUBMITTED',
        'PO_CREATED',
      ]);
    }
    const get = async (query) => (await api(app, admin).get(LOGS, query)).body.data;
    expect((await get({ action: 'USER_CREATED' })).total).toBe(1);
    expect((await get({ actorId: String(officer._id) })).total).toBe(2);
    expect((await get({ entityType: 'PurchaseOrder', entityId: poId })).total).toBe(2);
    expect((await get({ entityType: 'Vendor' })).total).toBe(0);
    const page2 = await get({ limit: 1, page: 2 });
    expect(page2).toMatchObject({ page: 2, limit: 1, total: 3 });
    expect(page2.items[0].action).toBe('PO_SUBMITTED');
    expect(Object.keys(page2.items[0].actorId).sort()).toEqual(['_id', 'name', 'role']);

    for (const query of [
      { foo: '1' },
      { entityType: 'Invoice' },
      { entityId: 'not-an-id' },
      { action: 'po_created' },
      { limit: 101 },
    ]) {
      expect((await api(app, admin).get(LOGS, query)).status).toBe(400);
    }
    expect((await request(app).get(LOGS)).status).toBe(401);
  });

  it('ACT-02 user create, role change and login leave no password, hash or token in logs', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const body = { name: 'Kai', email: 'kai@test.example', password: PASSWORD, role: 'APPROVER' };
    const created = await api(app, admin).post('/api/v1/users', body);
    expect(created.status).toBe(201);
    const id = created.body.data._id;
    expect(
      (await api(app, admin).patch(`/api/v1/users/${id}/role`, { role: 'ADMIN' })).status,
    ).toBe(200);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: body.email, password: PASSWORD });
    expect(login.status).toBe(200);

    const stored = JSON.stringify(await ActivityLog.find().lean());
    const served = JSON.stringify((await api(app, admin).get(LOGS)).body);
    expect(stored).toContain('USER_ROLE_CHANGED');
    for (const text of [stored, served]) {
      expect(text).not.toMatch(/password|hash|token/i);
      expect(text).not.toContain(PASSWORD);
      expect(text).not.toContain(login.body.data.token);
    }
    expect(served).not.toContain(admin.email);
  });
});
