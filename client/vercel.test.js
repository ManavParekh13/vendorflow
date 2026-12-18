import { describe, it, expect } from 'vitest';
import config from './vercel.json' with { type: 'json' };

// SEC-02 (audit F-01, F-03): the deployed SPA keeps a strict CSP and its deep-link fallback.
describe('SEC-02 client hosting config', () => {
  const headers = Object.fromEntries(config.headers[0].headers.map((h) => [h.key, h.value]));
  const csp = Object.fromEntries(
    headers['Content-Security-Policy'].split(';').map((d) => {
      const [name, ...values] = d.trim().split(/\s+/);
      return [name, values];
    }),
  );

  it('allows scripts only from the app itself and blocks framing and plugins', () => {
    expect(csp['script-src']).toEqual(["'self'"]);
    expect(csp['default-src']).toEqual(["'self'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['base-uri']).toEqual(["'self'"]);
    expect(csp['connect-src']).toEqual(["'self'", expect.stringMatching(/^https:\/\//)]);
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(config.headers[0].source).toBe('/(.*)');
  });

  it('serves index.html for every client route', () => {
    expect(config.rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }]);
  });
});
