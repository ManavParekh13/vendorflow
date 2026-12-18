import bcrypt from 'bcrypt';
import { createApp } from '../../src/app.js';
import { loadEnv } from '../../src/config/env.js';
import { User } from '../../src/models/index.js';
import { signToken } from '../../src/utils/token.js';
import { validEnv } from './env.js';

export const PASSWORD = 'correct-horse-battery';

// High auth limits by default so ordinary tests never hit 429; AUTH-12 lowers them.
export const makeEnv = (overrides = {}) =>
  loadEnv({
    ...validEnv,
    LOGIN_RATE_LIMIT_MAX: '1000',
    REGISTER_RATE_LIMIT_MAX: '1000',
    ...overrides,
  });

export const makeApp = (overrides, options) => createApp(makeEnv(overrides), options);

// Low bcrypt cost keeps fixtures fast; login compares any cost.
let passwordHash;
let sequence = 0;
export async function createUser(overrides = {}) {
  passwordHash ??= await bcrypt.hash(PASSWORD, 4);
  sequence += 1;
  return User.create({
    name: `User ${sequence}`,
    email: `user${sequence}@test.example`,
    passwordHash,
    role: 'PROCUREMENT_OFFICER',
    status: 'ACTIVE',
    ...overrides,
  });
}

export const bearer = (user) => ({
  Authorization: `Bearer ${signToken(user._id, makeEnv().JWT_SECRET)}`,
});

let codeSequence = 0;
export async function createVendor(overrides = {}) {
  const { Vendor } = await import('../../src/models/index.js');
  codeSequence += 1;
  return Vendor.create({
    vendorCode: `VEN-${String(codeSequence).padStart(4, '0')}`,
    name: `Vendor ${codeSequence}`,
    companyName: `Vendor ${codeSequence} Pvt Ltd`,
    email: `vendor${codeSequence}@test.example`,
    phone: '+91 90000 00000',
    address: {
      line1: '1 Road',
      city: 'Mumbai',
      state: 'Maharashtra',
      postalCode: '400001',
      country: 'India',
    },
    createdBy: overrides.createdBy ?? (await createUser({ role: 'ADMIN' }))._id,
    ...overrides,
  });
}

export async function createProduct(overrides = {}) {
  const { Product } = await import('../../src/models/index.js');
  codeSequence += 1;
  return Product.create({
    sku: `SKU-${String(codeSequence).padStart(4, '0')}`,
    name: `Product ${codeSequence}`,
    category: 'Stationery',
    unit: 'piece',
    unitPricePaise: 10_000,
    taxRateBps: 1_800,
    vendorId: overrides.vendorId ?? (await createVendor())._id,
    ...overrides,
  });
}
