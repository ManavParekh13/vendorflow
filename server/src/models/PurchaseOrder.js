import mongoose from 'mongoose';
import { PO_STATUSES } from '../constants/enums.js';
import { LIMITS } from '../constants/limits.js';
import { safeInt, text } from './fields.js';

const { ObjectId } = mongoose.Schema.Types;

const uniqueProductIds = (lines) =>
  new Set(lines.map((l) => String(l.productId))).size === lines.length;

const lineCount = (lines) => lines.length >= 1 && lines.length <= LIMITS.linesMax;

// Snapshot of the product at the time of the line (D-14).
const itemSchema = new mongoose.Schema(
  {
    productId: { type: ObjectId, ref: 'Product', required: true },
    productName: text({ required: true }),
    sku: text({ required: true }),
    unit: text({ required: true }),
    orderedQuantity: safeInt({ required: true, min: 1, max: LIMITS.quantityMax }),
    receivedQuantity: safeInt({ default: 0 }),
    unitPricePaise: safeInt({ required: true, max: LIMITS.unitPriceMaxPaise }),
    taxRateBps: safeInt({ required: true, max: LIMITS.taxRateMaxBps }),
    lineSubtotalPaise: safeInt({ required: true }),
    lineTaxPaise: safeInt({ required: true }),
    lineTotalPaise: safeInt({ required: true }),
  },
  { _id: false },
);

const receiptLineSchema = new mongoose.Schema(
  {
    productId: { type: ObjectId, ref: 'Product', required: true },
    quantity: safeInt({ required: true, min: 1, max: LIMITS.quantityMax }),
  },
  { _id: false },
);

// Lines are stored normalized (sorted by productId string) for idempotent replay (D-07).
const receiptSchema = new mongoose.Schema(
  {
    idempotencyKey: { type: String, required: true },
    lines: {
      type: [receiptLineSchema],
      validate: [
        { validator: lineCount, message: 'receipt must have 1-100 lines' },
        { validator: uniqueProductIds, message: 'receipt productIds must be unique' },
      ],
    },
    statusAfter: { type: String, enum: PO_STATUSES, required: true },
    receivedBy: { type: ObjectId, ref: 'User', required: true },
    receivedAt: { type: Date, required: true },
  },
  { _id: false },
);

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: { type: String, required: true, unique: true, match: /^PO-\d{4}-\d{6}$/ },
    vendorId: { type: ObjectId, ref: 'Vendor', required: true },
    items: {
      type: [itemSchema],
      validate: [
        { validator: lineCount, message: 'items must have 1-100 lines' },
        { validator: uniqueProductIds, message: 'item productIds must be unique' },
      ],
    },
    subtotalPaise: safeInt({ required: true }),
    taxPaise: safeInt({ required: true }),
    totalPaise: safeInt({ required: true }),
    status: { type: String, enum: PO_STATUSES, default: 'DRAFT' },
    createdBy: { type: ObjectId, ref: 'User', required: true },
    approvedBy: { type: ObjectId, ref: 'User' },
    approvedAt: Date,
    rejectedBy: { type: ObjectId, ref: 'User' },
    rejectedAt: Date,
    rejectionReason: {
      type: String,
      trim: true,
      minlength: LIMITS.rejectionReasonMin,
      maxlength: LIMITS.rejectionReasonMax,
    },
    orderedBy: { type: ObjectId, ref: 'User' },
    orderedAt: Date,
    // Calendar date in Asia/Kolkata, kept as text so no timezone shift can change it (D-23).
    expectedDeliveryDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    notes: { type: String, trim: true, maxlength: LIMITS.longTextMax },
    receipts: { type: [receiptSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      // Clients send `version` back on draft edits (CR-17).
      transform: (doc, ret) => {
        ret.version = ret.__v;
        delete ret.__v;
        return ret;
      },
    },
  },
);

purchaseOrderSchema.index({ status: 1, createdAt: -1 });
purchaseOrderSchema.index({ vendorId: 1, createdAt: -1 });

export const PurchaseOrder = mongoose.model('PurchaseOrder', purchaseOrderSchema);
