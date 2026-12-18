import mongoose from 'mongoose';
import { CODE_PATTERN, LIMITS } from '../constants/limits.js';
import { safeInt, text } from './fields.js';

const productSchema = new mongoose.Schema(
  {
    sku: text({ required: true, unique: true, uppercase: true, match: CODE_PATTERN }),
    name: text({ required: true }),
    description: { type: String, trim: true, maxlength: LIMITS.longTextMax },
    category: text({ required: true, index: true }),
    // A product never moves to another vendor (CR-23).
    vendorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: true,
      immutable: true,
      index: true,
    },
    unitPricePaise: safeInt({ required: true, max: LIMITS.unitPriceMaxPaise }),
    taxRateBps: safeInt({ required: true, max: LIMITS.taxRateMaxBps }),
    // No max: receiving may grow stock past the initial-stock limit, which the API enforces (D-10).
    stockQuantity: safeInt({ default: 0 }),
    reorderLevel: safeInt({ default: 0, max: LIMITS.stockMax }),
    unit: text({ required: true }),
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

export const Product = mongoose.model('Product', productSchema);
