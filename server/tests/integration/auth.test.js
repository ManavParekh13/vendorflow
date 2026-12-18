import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pino from 'pino';
import { loggerOptions } from '../../src/config/logger.js';
import { User } from '../../src/models/index.js';
import { REGISTRATION_MESSAGE } from '../../src/services/auth.service.js';
import { PASSWORD, bearer, createUser, makeApp, makeEnv } from '../fixtures/factories.js';

const app = makeApp({ REGISTRATION_ENABLED: 'true' });
const register = (body, target = app) => request(target).post('/api/v1/auth/register').send(body);
const login = (email, password = PASSWORD, target = app) =>
  request(target).post('/api/v1/auth/login').send({ email, password });

afterEach(() => vi.restoreAllMocks());

describe('registration', () => {
  it('AUTH-01 new email: 202 generic, PENDING officer, no hash in response', async () => {
    const res = await register({ name: 'New', email: 'New@Test.example', password: PASSWORD });
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ success: true, data: null, message: REGISTRATION_MESSAGE });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    const user = await User.findOne({ email: 'new@test.example' });
    expect(user).toMatchObject({
      role: 'PROCUREMENT_OFFICER',
      status: 'PENDING',
      isDemoAccount: false,
    });
  });

  it('AUTH-02 role or status fields are rejected', async () => {
    for (const extra of [{ role: 'ADMIN' }, { status: 'ACTIVE' }]) {
      const res = await register({
        name: 'X',
        email: 'x@test.example',
        password: PASSWORD,
        ...extra,
      });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await User.countDocuments()).toBe(0);
  });

  it('AUTH-03 existing email (other case): identical 202, existing user untouched', async () => {
    const existing = await createUser({ email: 'taken@test.example', role: 'ADMIN' });
    const fresh = await register({ name: 'A', email: 'other@test.example', password: PASSWORD });
    const dup = await register({ name: 'B', email: 'TAKEN@test.example', password: PASSWORD });
    expect(dup.status).toBe(202);
    expect(dup.body).toEqual(fresh.body);
    expect(await User.countDocuments({ email: 'taken@test.example' })).toBe(1);
    const after = await User.findById(existing._id).select('+passwordHash');
    expect(after).toMatchObject({ name: existing.name, role: 'ADMIN', status: 'ACTIVE' });
    expect(after.passwordHash).toBe(existing.passwordHash);
  });

  it('AUTH-04 registration disabled by default', async () => {
    const res = await register(
      { name: 'A', email: 'a@test.example', password: PASSWORD },
      makeApp(),
    );
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('REGISTRATION_DISABLED');
  });

  it('AUTH-05 password policy: 12 chars to 72 UTF-8 bytes, on register and POST /users', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const cases = [
      ['a'.repeat(11), false],
      ['a'.repeat(12), true],
      ['a'.repeat(72), true],
      ['é'.repeat(36) + 'a', false], // 37 characters but 73 bytes
    ];
    for (const [i, [password, ok]] of cases.entries()) {
      const reg = await register({ name: 'P', email: `p${i}@test.example`, password });
      expect(reg.status).toBe(ok ? 202 : 400);
      const created = await request(app)
        .post('/api/v1/users')
        .set(bearer(admin))
        .send({ name: 'P', email: `u${i}@test.example`, password, role: 'APPROVER' });
      expect(created.status).toBe(ok ? 201 : 400);
    }
  });
});

describe('login and tokens', () => {
  it('AUTH-06 ACTIVE login returns an HS256 token with only sub, iat, exp and a 2 h lifetime', async () => {
    const user = await createUser();
    const res = await login(user.email.toUpperCase());
    expect(res.status).toBe(200);
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    const { header, payload } = jwt.decode(res.body.data.token, { complete: true });
    expect(header.alg).toBe('HS256');
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'sub']);
    expect(payload.sub).toBe(String(user._id));
    expect(payload.exp - payload.iat).toBe(7200);
  });

  it('AUTH-07 unknown email and wrong password are indistinguishable and both run bcrypt', async () => {
    const user = await createUser();
    const compare = vi.spyOn(bcrypt, 'compare');
    const unknown = await login('nobody@test.example');
    const wrong = await login(user.email, 'wrong-password-123');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
    expect(unknown.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(compare).toHaveBeenCalledTimes(2);
  });

  it('AUTH-08 account status is revealed only after the password verifies', async () => {
    const pending = await createUser({ status: 'PENDING' });
    const deactivated = await createUser({ status: 'DEACTIVATED' });
    expect((await login(pending.email)).body.error.code).toBe('ACCOUNT_PENDING');
    expect((await login(deactivated.email)).body.error.code).toBe('ACCOUNT_DEACTIVATED');
    expect((await login(pending.email)).status).toBe(403);
    for (const u of [pending, deactivated]) {
      const res = await login(u.email, 'wrong-password-123');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
  });

  it('AUTH-09 expired, malformed, alg none, HS512 and foreign-secret tokens are rejected', async () => {
    const user = await createUser();
    const secret = makeEnv().JWT_SECRET;
    const sub = String(user._id);
    const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub }),
    ).toString('base64url')}.`;
    const tokens = [
      jwt.sign({ sub }, secret, { algorithm: 'HS256', expiresIn: -10 }),
      'not-a-token',
      unsigned,
      jwt.sign({ sub }, secret, { algorithm: 'HS512', expiresIn: 60 }),
      jwt.sign({ sub }, 'another-secret-that-is-long-enough-123', { expiresIn: 60 }),
    ];
    for (const token of tokens) {
      const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    }
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set(bearer(user))).status).toBe(200);
  });

  it('AUTH-10 deactivation and role changes after issue apply immediately', async () => {
    const officer = await createUser();
    const headers = bearer(officer);
    expect((await request(app).get('/api/v1/users').set(headers)).status).toBe(403);
    await User.updateOne({ _id: officer._id }, { role: 'ADMIN' });
    expect((await request(app).get('/api/v1/users').set(headers)).status).toBe(200);
    await User.updateOne({ _id: officer._id }, { status: 'DEACTIVATED' });
    expect((await request(app).get('/api/v1/auth/me').set(headers)).status).toBe(401);
  });

  it('GET /auth/me returns the current user; logout succeeds', async () => {
    const user = await createUser();
    const me = await request(app).get('/api/v1/auth/me').set(bearer(user));
    expect(me.body.data).toMatchObject({ email: user.email, role: user.role });
    expect(me.body.data).not.toHaveProperty('passwordHash');
    expect((await request(app).post('/api/v1/auth/logout').set(bearer(user))).status).toBe(200);
  });
});

describe('access control and abuse limits', () => {
  it('AUTH-11 officers and approvers get 403 on every /users endpoint', async () => {
    const target = await createUser();
    for (const role of ['PROCUREMENT_OFFICER', 'APPROVER']) {
      const headers = bearer(await createUser({ role }));
      const calls = [
        request(app).get('/api/v1/users').set(headers),
        request(app)
          .post('/api/v1/users')
          .set(headers)
          .send({ name: 'n', email: 'n@test.example', password: PASSWORD, role: 'ADMIN' }),
        request(app).patch(`/api/v1/users/${target._id}/role`).set(headers).send({ role: 'ADMIN' }),
        request(app)
          .patch(`/api/v1/users/${target._id}/status`)
          .set(headers)
          .send({ status: 'DEACTIVATED' }),
      ];
      for (const res of await Promise.all(calls)) {
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe('FORBIDDEN');
      }
    }
  });

  it('AUTH-12 login and register limits are enforced separately', async () => {
    const limited = makeApp({
      REGISTRATION_ENABLED: 'true',
      LOGIN_RATE_LIMIT_MAX: '2',
      REGISTER_RATE_LIMIT_MAX: '2',
    });
    const statuses = [];
    for (let i = 0; i < 3; i += 1)
      statuses.push((await login('x@test.example', PASSWORD, limited)).status);
    expect(statuses).toEqual([401, 401, 429]);
    const third = await login('x@test.example', PASSWORD, limited);
    expect(third.body.error.code).toBe('RATE_LIMITED');

    const regs = [];
    for (let i = 0; i < 3; i += 1) {
      regs.push(
        (await register({ name: 'R', email: `r${i}@test.example`, password: PASSWORD }, limited))
          .status,
      );
    }
    expect(regs).toEqual([202, 202, 429]);
  });

  it('AUTH-13 logs never contain passwords, hashes or tokens', async () => {
    const lines = [];
    const logger = pino(
      { ...loggerOptions, level: 'trace' },
      { write: (line) => lines.push(line) },
    );
    const logged = makeApp({ REGISTRATION_ENABLED: 'true' }, { logger });
    const admin = await createUser({ role: 'ADMIN' });
    const secretPassword = 'a-very-secret-password-42';

    await register({ name: 'L', email: 'log@test.example', password: secretPassword }, logged);
    await createUser({ email: 'login@test.example' });
    const { token } = (await login('login@test.example', PASSWORD, logged)).body.data;
    await request(logged).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
    await request(logged).post('/api/v1/users').set(bearer(admin)).send({
      name: 'C',
      email: 'created@test.example',
      password: secretPassword,
      role: 'APPROVER',
    });

    const output = lines.join('');
    const hashes = (await User.find().select('+passwordHash')).map((u) => u.passwordHash);
    expect(lines.length).toBeGreaterThan(0);
    expect(output).not.toContain(secretPassword);
    expect(output).not.toContain(PASSWORD);
    expect(output).not.toContain(token);
    expect(output).not.toContain(bearer(admin).Authorization.slice(7));
    for (const hash of hashes) expect(output).not.toContain(hash);
  });
});
