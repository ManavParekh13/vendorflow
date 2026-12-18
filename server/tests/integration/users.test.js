import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { ActivityLog, User } from '../../src/models/index.js';
import { PASSWORD, bearer, createUser, makeApp } from '../fixtures/factories.js';

const app = makeApp();
const patch = (actor, target, field, value) =>
  request(app)
    .patch(`/api/v1/users/${target._id}/${field}`)
    .set(bearer(actor))
    .send({ [field]: value });

describe('user administration', () => {
  it('USR-01 admin creates an ACTIVE user (audited, can log in); duplicate 409; unknown role 400', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const body = { name: 'Nina', email: 'Nina@Test.example', password: PASSWORD, role: 'APPROVER' };
    const res = await request(app).post('/api/v1/users').set(bearer(admin)).send(body);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      email: 'nina@test.example',
      role: 'APPROVER',
      status: 'ACTIVE',
    });
    expect(res.body.data).not.toHaveProperty('passwordHash');

    const log = await ActivityLog.findOne({ action: 'USER_CREATED' }).lean();
    expect(log).toMatchObject({
      entityType: 'User',
      metadata: { email: 'nina@test.example', role: 'APPROVER' },
    });
    expect(log.actorId.equals(admin._id)).toBe(true);

    const signIn = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nina@test.example', password: PASSWORD });
    expect(signIn.status).toBe(200);

    const dup = await request(app).post('/api/v1/users').set(bearer(admin)).send(body);
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('DUPLICATE');
    const badRole = await request(app)
      .post('/api/v1/users')
      .set(bearer(admin))
      .send({ ...body, email: 'z@test.example', role: 'ROOT' });
    expect(badRole.status).toBe(400);
  });

  it('USR-02 list supports pagination, search and filters; rejects bad limits and filters', async () => {
    const admin = await createUser({ role: 'ADMIN', name: 'Zed Admin' });
    for (let i = 0; i < 5; i += 1) await createUser({ name: `Officer ${i}` });
    await createUser({ name: 'Pending Pat', status: 'PENDING' });
    const get = (query) => request(app).get('/api/v1/users').query(query).set(bearer(admin));

    const page = await get({ page: 2, limit: 2 });
    expect(page.status).toBe(200);
    expect(page.body.data).toMatchObject({ page: 2, limit: 2, total: 7 });
    expect(page.body.data.items).toHaveLength(2);
    expect(JSON.stringify(page.body)).not.toContain('passwordHash');

    expect((await get({ q: 'pending' })).body.data.items.map((u) => u.name)).toEqual([
      'Pending Pat',
    ]);
    expect((await get({ status: 'PENDING' })).body.data.total).toBe(1);
    expect((await get({ role: 'ADMIN' })).body.data.total).toBe(1);
    expect((await get({ q: '(.*' })).status).toBe(200);
    expect((await get({ limit: 101 })).status).toBe(400);
    expect((await get({ sortBy: 'password' })).status).toBe(400);
  });

  it('USR-03 activate a PENDING user, change a role (each audited); PENDING cannot be set', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const pending = await createUser({ status: 'PENDING' });

    const activated = await patch(admin, pending, 'status', 'ACTIVE');
    expect(activated.status).toBe(200);
    expect(activated.body.data.status).toBe('ACTIVE');
    const promoted = await patch(admin, pending, 'role', 'APPROVER');
    expect(promoted.body.data.role).toBe('APPROVER');

    const logs = await ActivityLog.find({ entityId: pending._id }).sort({ createdAt: 1 }).lean();
    expect(logs.map((l) => [l.action, l.metadata])).toEqual([
      ['USER_STATUS_CHANGED', { from: 'PENDING', to: 'ACTIVE' }],
      ['USER_ROLE_CHANGED', { from: 'PROCUREMENT_OFFICER', to: 'APPROVER' }],
    ]);
    expect((await patch(admin, pending, 'status', 'PENDING')).status).toBe(400);
  });

  it('USR-04 an admin cannot change their own role or status', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    await createUser({ role: 'ADMIN' });
    for (const [field, value] of [
      ['role', 'APPROVER'],
      ['status', 'DEACTIVATED'],
    ]) {
      const res = await patch(admin, admin, field, value);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('SELF_CHANGE_FORBIDDEN');
    }
  });

  it('USR-05 two admins removing each other concurrently always leave an active admin', async () => {
    for (const [field, value] of [
      ['status', 'DEACTIVATED'],
      ['role', 'PROCUREMENT_OFFICER'],
    ]) {
      for (let i = 0; i < 5; i += 1) {
        await User.deleteMany({});
        const a = await createUser({ role: 'ADMIN' });
        const b = await createUser({ role: 'ADMIN' });
        const results = await Promise.all([patch(a, b, field, value), patch(b, a, field, value)]);
        const statuses = results.map((r) => r.status).sort();
        expect(statuses[0]).toBe(200);
        expect([401, 403, 409]).toContain(statuses[1]);
        expect(await User.countDocuments({ role: 'ADMIN', status: 'ACTIVE' })).toBe(1);
      }
    }
  });

  it('USR-06 demo accounts are protected from role and status changes', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const demo = await createUser({ isDemoAccount: true });
    for (const [field, value] of [
      ['role', 'ADMIN'],
      ['status', 'DEACTIVATED'],
    ]) {
      const res = await patch(admin, demo, field, value);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('PROTECTED_ACCOUNT');
    }
    expect(await User.findById(demo._id).lean()).toMatchObject({
      role: 'PROCUREMENT_OFFICER',
      status: 'ACTIVE',
    });
    expect(await ActivityLog.countDocuments()).toBe(0);
  });

  it('unknown or malformed user ids', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const unknown = await patch(admin, { _id: '6650f0f0f0f0f0f0f0f0f0f0' }, 'role', 'APPROVER');
    expect(unknown.status).toBe(404);
    const malformed = await patch(admin, { _id: 'nope' }, 'role', 'APPROVER');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_ID');
  });
});
