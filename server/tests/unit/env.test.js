import { describe, it, expect } from 'vitest';
import { loadEnv, JWT_SECRET_PLACEHOLDER } from '../../src/config/env.js';
import { validEnv } from '../fixtures/env.js';

describe('SYS-03 environment validation', () => {
  it('accepts a valid environment and applies safe defaults', () => {
    const env = loadEnv(validEnv);
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173']);
    expect(env.TRUST_PROXY).toBe(false);
    expect(env.REGISTRATION_ENABLED).toBe(false);
    expect(loadEnv({ ...validEnv, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
  });

  it.each([
    ['missing JWT_SECRET', { JWT_SECRET: undefined }, /CONFIG_ERROR.*JWT_SECRET/],
    ['short JWT_SECRET', { JWT_SECRET: 'x'.repeat(31) }, /JWT_SECRET: must be at least 32/],
    ['placeholder JWT_SECRET', { JWT_SECRET: JWT_SECRET_PLACEHOLDER }, /JWT_SECRET: must not be/],
    ['TRUST_PROXY=true', { TRUST_PROXY: 'true' }, /TRUST_PROXY: must be a hop count/],
    ['missing CORS_ORIGINS', { CORS_ORIGINS: undefined }, /CONFIG_ERROR.*CORS_ORIGINS/],
    ['CORS_ORIGINS wildcard', { CORS_ORIGINS: '*' }, /CONFIG_ERROR.*CORS_ORIGINS/],
    ['missing MONGODB_URI', { MONGODB_URI: undefined }, /CONFIG_ERROR.*MONGODB_URI/],
  ])('rejects %s with a named error', (_name, override, message) => {
    expect(() => loadEnv({ ...validEnv, ...override })).toThrow(message);
  });
});
