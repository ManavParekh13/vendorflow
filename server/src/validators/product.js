import { z } from 'zod';
import { LIMITS } from '../constants/limits.js';
import { name, objectId, pagination, queryBoolean, searchQuery } from './common.js';
import { code } from './vendor.js';

const int = (min, max) => z.number().int().min(min).max(max);

const productFields = {
  name,
  description: z.string().trim().max(LIMITS.longTextMax).optional(),
  category: name,
  unit: name,
  unitPricePaise: int(0, LIMITS.unitPriceMaxPaise),
  taxRateBps: int(0, LIMITS.taxRateMaxBps),
  reorderLevel: int(0, LIMITS.stockMax).optional(),
};

// Initial stock is accepted only at creation (D-10).
export const createProductBody = z.strictObject({
  sku: code,
  vendorId: objectId,
  stockQuantity: int(0, LIMITS.stockMax).optional(),
  ...productFields,
});

// Strict: stockQuantity, vendorId and sku are rejected with 400 (BR-12, CR-23).
export const updateProductBody = z
  .strictObject(productFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'provide at least one field');

export const listProductsQuery = z.strictObject({
  ...pagination,
  q: searchQuery,
  vendorId: objectId.optional(),
  category: name.optional(),
  isActive: queryBoolean.optional(),
  orderable: queryBoolean.optional(),
  sort: z
    .enum([
      'name',
      '-name',
      'sku',
      '-sku',
      'stockQuantity',
      '-stockQuantity',
      'createdAt',
      '-createdAt',
    ])
    .default('-createdAt'),
});

export const lowStockQuery = z.strictObject({ ...pagination });
