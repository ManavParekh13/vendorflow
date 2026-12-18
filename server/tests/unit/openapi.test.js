import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

// The 36 endpoints of SPECIFICATION.md §7; the OpenAPI file must document exactly these.
const ENDPOINTS = [
  'get /health',
  'get /ready',
  'post /auth/register',
  'post /auth/login',
  'get /auth/me',
  'post /auth/logout',
  'get /users',
  'post /users',
  'patch /users/{id}/role',
  'patch /users/{id}/status',
  'get /vendors',
  'post /vendors',
  'get /vendors/{id}',
  'patch /vendors/{id}',
  'patch /vendors/{id}/archive',
  'patch /vendors/{id}/restore',
  'get /products/low-stock',
  'get /products',
  'post /products',
  'get /products/{id}',
  'patch /products/{id}',
  'patch /products/{id}/archive',
  'patch /products/{id}/restore',
  'get /purchase-orders',
  'post /purchase-orders',
  'get /purchase-orders/{id}',
  'patch /purchase-orders/{id}',
  'post /purchase-orders/{id}/submit',
  'post /purchase-orders/{id}/cancel',
  'post /purchase-orders/{id}/approve',
  'post /purchase-orders/{id}/reject',
  'post /purchase-orders/{id}/order',
  'post /purchase-orders/{id}/receive',
  'get /dashboard/summary',
  'get /dashboard/procurement-trends',
  'get /activity-logs',
];

// shortcut: reads the fixed indentation of our own file instead of a YAML parser (none installed).
function documented() {
  const lines = readFileSync(new URL('../../src/docs/openapi.yaml', import.meta.url), 'utf8').split(
    /\r?\n/,
  );
  const found = [];
  let path;
  let inPaths = false;
  for (const line of lines) {
    if (/^\S/.test(line)) inPaths = line === 'paths:';
    if (!inPaths) continue;
    const p = line.match(/^ {2}(\/\S*):$/);
    if (p) path = p[1];
    const m = line.match(/^ {4}(get|post|patch|put|delete):$/);
    if (m) found.push(`${m[1]} ${path}`);
  }
  return found;
}

describe('OpenAPI document', () => {
  it('documents exactly the 36 endpoints, each once, with an operationId', () => {
    const ops = documented();
    expect(ops).toHaveLength(36);
    expect([...ops].sort()).toEqual([...ENDPOINTS].sort());
    const text = readFileSync(new URL('../../src/docs/openapi.yaml', import.meta.url), 'utf8');
    expect(text.match(/^ {6}operationId: /gm)).toHaveLength(36);
  });
});
