import { z } from 'zod';
import { CODE_PATTERN } from '../constants/limits.js';
import { email, name, pagination, searchQuery } from './common.js';

const text = name;
export const code = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.string().regex(CODE_PATTERN, 'use 2-30 of A-Z, 0-9 and -'));

const address = z.strictObject({
  line1: text,
  line2: text.optional(),
  city: text,
  state: text,
  postalCode: text,
  country: text,
});

const vendorFields = {
  name: text,
  companyName: text,
  email,
  phone: z.string().trim().min(1).max(30),
  category: text.optional(),
  address,
};

export const createVendorBody = z.strictObject({ vendorCode: code, ...vendorFields });

// vendorCode is the vendor's permanent identity and status changes only through archive/restore.
export const updateVendorBody = z
  .strictObject(vendorFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'provide at least one field');

export const listVendorsQuery = z.strictObject({
  ...pagination,
  q: searchQuery,
  status: z.enum(['ACTIVE', 'ARCHIVED']).optional(),
  category: text.optional(),
  sort: z.enum(['name', '-name', 'createdAt', '-createdAt']).default('-createdAt'),
});
