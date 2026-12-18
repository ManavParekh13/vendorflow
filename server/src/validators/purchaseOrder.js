import { z } from 'zod';
import { LIMITS } from '../constants/limits.js';
import { PO_STATUSES } from '../constants/enums.js';
import { objectId, pagination } from './common.js';

const uniqueProducts = (lines) => new Set(lines.map((l) => l.productId)).size === lines.length;

export const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD')
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }, 'not a real calendar date');

const quantity = z.number().int().min(1).max(LIMITS.quantityMax);

// Strict items: client-supplied prices, taxes or totals are rejected (BR-05).
const items = z
  .array(z.strictObject({ productId: objectId, orderedQuantity: quantity }))
  .min(1, 'add at least one product')
  .max(LIMITS.linesMax)
  .refine(uniqueProducts, 'each product may appear only once');

const notes = z.string().trim().max(LIMITS.longTextMax);

export const createPoBody = z.strictObject({
  vendorId: objectId,
  items,
  expectedDeliveryDate: calendarDate.optional(),
  notes: notes.optional(),
});

// vendorId is fixed after creation; `version` is required to prevent silent overwrites (CR-17).
export const updatePoBody = z
  .strictObject({
    version: z.number().int().min(0),
    items: items.optional(),
    expectedDeliveryDate: calendarDate.nullable().optional(),
    notes: notes.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 1, 'provide at least one field to change');

export const listPoQuery = z.strictObject({
  ...pagination,
  q: z.string().trim().min(1).max(30).optional(),
  status: z.enum(PO_STATUSES).optional(),
  vendorId: objectId.optional(),
  createdBy: objectId.optional(),
  createdFrom: calendarDate.optional(),
  createdTo: calendarDate.optional(),
  sort: z.enum(['createdAt', '-createdAt', 'totalPaise', '-totalPaise']).default('-createdAt'),
});

// BR-10: a rejection needs a real reason (whitespace-only fails after trimming).
export const rejectBody = z.strictObject({
  reason: z.string().trim().min(LIMITS.rejectionReasonMin).max(LIMITS.rejectionReasonMax),
});

export const receiveBody = z.strictObject({
  idempotencyKey: z.uuid(),
  lines: z
    .array(z.strictObject({ productId: objectId, quantity }))
    .min(1)
    .max(LIMITS.linesMax)
    .refine(uniqueProducts, 'each product may appear only once'),
});
