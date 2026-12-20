import { randomUUID } from 'node:crypto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { ActivityLog, Counter, Product, PurchaseOrder } from '../../src/models/index.js';
import { bearer, createUser, makeApp } from '../fixtures/factories.js';
import { api, draftBody, procurementSetup } from '../fixtures/procurement.js';

const app = makeApp();
const V1 = '/api/v1';
const PO = `${V1}/purchase-orders`;
const ID = '0123456789abcdef01234567';

afterEach(() => vi.restoreAllMocks());

// Every endpoint of SPECIFICATION.md §7 except the four public ones (health, ready, register, login).
const PROTECTED = [
  ['get', '/auth/me'],
  ['post', '/auth/logout'],
  ['get', '/users'],
  ['post', '/users'],
  ['patch', `/users/${ID}/role`],
  ['patch', `/users/${ID}/status`],
  ['get', '/vendors'],
  ['get', `/vendors/${ID}`],
  ['post', '/vendors'],
  ['patch', `/vendors/${ID}`],
  ['patch', `/vendors/${ID}/archive`],
  ['patch', `/vendors/${ID}/restore`],
  ['get', '/products/low-stock'],
  ['get', '/products'],
  ['get', `/products/${ID}`],
  ['post', '/products'],
  ['patch', `/products/${ID}`],
  ['patch', `/products/${ID}/archive`],
  ['patch', `/products/${ID}/restore`],
  ['get', '/purchase-orders'],
  ['get', `/purchase-orders/${ID}`],
  ['post', '/purchase-orders'],
  ['patch', `/purchase-orders/${ID}`],
  ['post', `/purchase-orders/${ID}/submit`],
  ['post', `/purchase-orders/${ID}/cancel`],
  ['post', `/purchase-orders/${ID}/approve`],
  ['post', `/purchase-orders/${ID}/reject`],
  ['post', `/purchase-orders/${ID}/order`],
  ['post', `/purchase-orders/${ID}/receive`],
  ['get', '/dashboard/summary'],
  ['get', '/dashboard/procurement-trends'],
  ['get', '/activity-logs'],
];

// Role-restricted at the route (the rest are decided per record in the services).
const BUYER_ONLY = [
  ['post', '/vendors'],
  ['patch', `/vendors/${ID}`],
  ['patch', `/vendors/${ID}/archive`],
  ['patch', `/vendors/${ID}/restore`],
  ['post', '/products'],
  ['patch', `/products/${ID}`],
  ['patch', `/products/${ID}/archive`],
  ['patch', `/products/${ID}/restore`],
  ['post', '/purchase-orders'],
  ['post', `/purchase-orders/${ID}/order`],
  ['post', `/purchase-orders/${ID}/receive`],
];

describe('authorization sweep', () => {
  it('REG-01 all 32 protected endpoints give 401 UNAUTHENTICATED without a valid token', async () => {
    expect(PROTECTED).toHaveLength(32);
    for (const [method, path] of PROTECTED) {
      for (const headers of [{}, { Authorization: 'Bearer not-a-token' }]) {
        const res = await request(app)[method](`${V1}${path}`).set(headers).send({});
        expect([method, path, res.status, res.body.error?.code]).toEqual([
          method,
          path,
          401,
          'UNAUTHENTICATED',
        ]);
      }
    }
  });

  it('REG-02 an approver gets 403 on every buyer-only route, before any validation', async () => {
    const approver = await createUser({ role: 'APPROVER' });
    for (const [method, path] of BUYER_ONLY) {
      // Empty bodies would be 400 if validation ran first; 403 proves the role check comes first.
      const res = await request(app)[method](`${V1}${path}`).set(bearer(approver)).send({});
      expect([method, path, res.status, res.body.error?.code]).toEqual([
        method,
        path,
        403,
        'FORBIDDEN',
      ]);
    }
  });
});

describe('concurrency, idempotency and rollback gaps', () => {
  it('REG-03 two edits with the same version: exactly one wins, the other gets STALE_VERSION', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const created = await api(app, officer).post(PO, draftBody(vendor, [[paper, 1]]));
    const { _id: id, version } = created.body.data;
    const edit = (notes) => api(app, officer).patch(`${PO}/${id}`, { version, notes });
    const results = await Promise.all([edit('first'), edit('second')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409).body.error.code).toBe('STALE_VERSION');
    const winner = results.find((r) => r.status === 200).body.data;
    const stored = (await api(app, officer).get(`${PO}/${id}`)).body.data;
    expect(stored.notes).toBe(winner.notes);
    expect(stored.version).toBe(version + 1);
    expect(await ActivityLog.countDocuments({ action: 'PO_UPDATED', entityId: id })).toBe(1);
  });

  it('REG-04 an idempotency key is scoped to its PO: the same key on another PO is a new receipt', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const approver = await createUser({ role: 'APPROVER' });
    const orderedPo = async () => {
      const id = (await api(app, officer).post(PO, draftBody(vendor, [[paper, 5]]))).body.data._id;
      for (const [user, action] of [
        [officer, 'submit'],
        [approver, 'approve'],
        [officer, 'order'],
      ]) {
        expect((await api(app, user).post(`${PO}/${id}/${action}`)).status).toBe(200);
      }
      return id;
    };
    const [a, b] = [await orderedPo(), await orderedPo()];
    const key = randomUUID();
    const body = (quantity) => ({
      idempotencyKey: key,
      lines: [{ productId: String(paper._id), quantity }],
    });
    const first = await api(app, officer).post(`${PO}/${a}/receive`, body(2));
    const second = await api(app, officer).post(`${PO}/${b}/receive`, body(3));
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.body.data.replayed).toBe(false);
    expect(second.body.data.purchaseOrder.items[0].receivedQuantity).toBe(3);
    expect((await Product.findById(paper._id)).stockQuantity).toBe(25 + 2 + 3);
  });

  it('REG-05 a failed audit on PO create leaves no PO and does not consume the PO number', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const first = await api(app, officer).post(PO, draftBody(vendor, [[paper, 1]]));
    const { seq: seqBefore } = await Counter.findOne().lean();
    vi.spyOn(ActivityLog, 'create').mockRejectedValueOnce(new Error('forced audit failure'));
    const failed = await api(app, officer).post(PO, draftBody(vendor, [[paper, 2]]));
    expect(failed.status).toBe(500);
    expect(await PurchaseOrder.countDocuments()).toBe(1);
    expect((await Counter.findOne().lean()).seq).toBe(seqBefore);
    const next = await api(app, officer).post(PO, draftBody(vendor, [[paper, 3]]));
    const seq = (n) => Number(n.split('-').at(-1));
    expect(seq(next.body.data.poNumber)).toBe(seq(first.body.data.poNumber) + 1);
  });

  it('REG-06 a failed audit on approve leaves the PO pending with no decision recorded', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const id = (await api(app, officer).post(PO, draftBody(vendor, [[paper, 1]]))).body.data._id;
    await api(app, officer).post(`${PO}/${id}/submit`);
    const approver = await createUser({ role: 'APPROVER' });
    vi.spyOn(ActivityLog, 'create').mockRejectedValueOnce(new Error('forced audit failure'));
    expect((await api(app, approver).post(`${PO}/${id}/approve`)).status).toBe(500);
    const po = await PurchaseOrder.findById(id).lean();
    expect(po.status).toBe('PENDING_APPROVAL');
    expect(po.approvedBy).toBeUndefined();
    expect(po.approvedAt).toBeUndefined();
    // The approver can retry once the failure clears.
    expect((await api(app, approver).post(`${PO}/${id}/approve`)).status).toBe(200);
  });

  it('REG-07 renaming or re-pricing a product never changes an existing PO line snapshot', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const created = (await api(app, officer).post(PO, draftBody(vendor, [[paper, 2]]))).body.data;
    const before = created.items[0];
    const patch = await api(app, officer).patch(`${V1}/products/${paper._id}`, {
      name: 'Renamed paper',
      unit: 'ream',
      unitPricePaise: 999_999,
      taxRateBps: 0,
    });
    expect(patch.status).toBe(200);
    const after = (await api(app, officer).get(`${PO}/${created._id}`)).body.data;
    expect(after.items[0]).toEqual(before);
    expect(after.totalPaise).toBe(created.totalPaise);
    expect(before).toMatchObject({ productName: 'Paper', unit: 'piece', unitPricePaise: 250_000 });
  });
});

describe('audit findings (docs/SECURITY_AUDIT.md)', () => {
  it('SEC-01 (F-02) user emails in activity metadata are visible to admins only', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const body = {
      name: 'Ria',
      email: 'ria@test.example',
      password: 'correct-horse-battery',
      role: 'APPROVER',
    };
    expect((await api(app, admin).post(`${V1}/users`, body)).status).toBe(201);
    const officer = await createUser({ role: 'PROCUREMENT_OFFICER' });
    const approver = await createUser({ role: 'APPROVER' });
    for (const viewer of [officer, approver]) {
      const logs = (await api(app, viewer).get(`${V1}/activity-logs`)).body.data.items;
      const summary = (await api(app, viewer).get(`${V1}/dashboard/summary`)).body.data;
      for (const entry of [...logs, ...summary.recentActivity]) {
        expect(entry.action).toBe('USER_CREATED');
        expect(entry.metadata).toEqual({ role: 'APPROVER' });
      }
      expect(JSON.stringify({ logs, summary })).not.toContain('ria@test.example');
    }
    const forAdmin = (await api(app, admin).get(`${V1}/activity-logs`)).body.data.items[0];
    expect(forAdmin.metadata).toEqual({ email: 'ria@test.example', role: 'APPROVER' });
    // The stored entry is never altered.
    expect((await ActivityLog.findOne().lean()).metadata.email).toBe('ria@test.example');
  });
});

describe('Code0 findings (AI_DEVELOPMENT.md, activity 2)', () => {
  const upper = (doc) => String(doc._id).toUpperCase();

  it('CODE0-01 an uppercase product id works on create and receive like the lowercase one', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const approver = await createUser({ role: 'APPROVER' });
    const created = await api(app, officer).post(PO, {
      vendorId: upper(vendor),
      items: [{ productId: upper(paper), orderedQuantity: 4 }],
    });
    expect(created.status).toBe(201);
    const id = created.body.data._id;
    expect(created.body.data.items[0].productId).toBe(String(paper._id));
    for (const [user, action] of [
      [officer, 'submit'],
      [approver, 'approve'],
      [officer, 'order'],
    ]) {
      expect((await api(app, user).post(`${PO}/${id.toUpperCase()}/${action}`)).status).toBe(200);
    }
    const received = await api(app, officer).post(`${PO}/${id}/receive`, {
      idempotencyKey: randomUUID(),
      lines: [{ productId: upper(paper), quantity: 4 }],
    });
    expect(received.status).toBe(200);
    expect((await Product.findById(paper._id)).stockQuantity).toBe(25 + 4);
  });

  it('CODE0-03 an oversized JSON body is a 400 VALIDATION_ERROR (SPECIFICATION.md §8)', async () => {
    const res = await request(app)
      .post(`${V1}/vendors`)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ name: 'x'.repeat(200 * 1024) }));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('CODE0-02 the same product in two letter cases is a duplicate line (400)', async () => {
    const { officer, vendor, paper } = await procurementSetup();
    const res = await api(app, officer).post(PO, {
      vendorId: String(vendor._id),
      items: [
        { productId: String(paper._id), orderedQuantity: 1 },
        { productId: upper(paper), orderedQuantity: 1 },
      ],
    });
    expect(res.status).toBe(400);
  });
});
