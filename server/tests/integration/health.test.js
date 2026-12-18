import { describe, it, expect, inject } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import { validEnv } from '../fixtures/env.js';

const app = createApp(loadEnv(validEnv));

describe('SYS-01 health, readiness and unknown routes', () => {
  it('GET /api/v1/health reports status, db and registrationEnabled', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: { status: 'ok', db: 'up', registrationEnabled: false },
      message: 'OK',
    });
  });

  it('reflects REGISTRATION_ENABLED', async () => {
    const enabled = createApp(loadEnv({ ...validEnv, REGISTRATION_ENABLED: 'true' }));
    const res = await request(enabled).get('/api/v1/health');
    expect(res.body.data.registrationEnabled).toBe(true);
  });

  it('GET /api/v1/ready returns 200 when the database is available', async () => {
    const res = await request(app).get('/api/v1/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { status: 'ready' }, message: 'OK' });
  });

  it('with the database disconnected: ready is 503, health stays 200 and reports degradation', async () => {
    await mongoose.disconnect();
    try {
      const ready = await request(app).get('/api/v1/ready');
      expect(ready.status).toBe(503);
      expect(ready.body).toEqual({
        success: false,
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Database unavailable' },
      });

      const health = await request(app).get('/api/v1/health');
      expect(health.status).toBe(200);
      expect(health.body.data).toEqual({
        status: 'degraded',
        db: 'down',
        registrationEnabled: false,
      });
    } finally {
      await mongoose.connect(inject('mongoUri'), { dbName: 'vendorflow_test' });
    }
  });

  it('unknown route returns the 404 error envelope', async () => {
    const res = await request(app).get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    });
  });

  it('malformed JSON returns a 400 envelope, not a 500', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('allows only allowlisted CORS origins', async () => {
    const ok = await request(app).get('/api/v1/health').set('Origin', 'http://localhost:5173');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const bad = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('SYS-04 client address in request logs', () => {
  it('logs the forwarded client IP only when TRUST_PROXY trusts the hop', async () => {
    const { pino } = await import('pino');
    const { loggerOptions } = await import('../../src/config/logger.js');
    const ipFor = async (trustProxy) => {
      const lines = [];
      const logger = pino(
        { ...loggerOptions, level: 'info' },
        { write: (line) => lines.push(JSON.parse(line)) },
      );
      const logged = createApp(loadEnv({ ...validEnv, TRUST_PROXY: trustProxy }), { logger });
      await request(logged).get('/api/v1/health').set('X-Forwarded-For', '203.0.113.7');
      return lines.find((l) => l.req?.url === '/api/v1/health').ip;
    };
    expect(await ipFor('1')).toBe('203.0.113.7');
    expect(await ipFor('false')).not.toBe('203.0.113.7');
  });
});
