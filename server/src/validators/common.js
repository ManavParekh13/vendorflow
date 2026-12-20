import { z } from 'zod';
import mongoose from 'mongoose';
import { LIMITS } from '../constants/limits.js';

export const objectId = z
  .string()
  .refine((v) => mongoose.isObjectIdOrHexString(v) && /^[a-f\d]{24}$/i.test(v), 'invalid id')
  // Services compare ids as lowercase strings; an uppercase id caused a 500 (Code0 activity 2).
  .transform((v) => v.toLowerCase());

export const idParams = z.strictObject({ id: objectId });

export const pagination = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const searchQuery = z.string().trim().min(1).max(100).optional();

export const queryBoolean = z.enum(['true', 'false']).transform((v) => v === 'true');

export const name = z.string().trim().min(1).max(LIMITS.textMax);

export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
