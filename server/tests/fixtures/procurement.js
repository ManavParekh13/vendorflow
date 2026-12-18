import request from 'supertest';
import { bearer, createProduct, createUser, createVendor } from './factories.js';

// A buyer, an active vendor and two products with known prices for PO tests.
export async function procurementSetup(overrides = {}) {
  const officer = await createUser({ role: 'PROCUREMENT_OFFICER' });
  const vendor = await createVendor({ createdBy: officer._id });
  const paper = await createProduct({
    vendorId: vendor._id,
    name: 'Paper',
    unitPricePaise: 250_000,
    taxRateBps: 1_800,
    stockQuantity: 25,
    ...overrides.paper,
  });
  const pens = await createProduct({
    vendorId: vendor._id,
    name: 'Pens',
    unitPricePaise: 1_001,
    taxRateBps: 500,
    ...overrides.pens,
  });
  return { officer, vendor, paper, pens };
}

export const api = (app, user) => ({
  get: (url, query) =>
    request(app)
      .get(url)
      .query(query ?? {})
      .set(bearer(user)),
  post: (url, body) => request(app).post(url).set(bearer(user)).send(body),
  patch: (url, body) => request(app).patch(url).set(bearer(user)).send(body),
});

export const draftBody = (vendor, lines, extra = {}) => ({
  vendorId: String(vendor._id),
  items: lines.map(([product, orderedQuantity]) => ({
    productId: String(product._id),
    orderedQuantity,
  })),
  ...extra,
});
