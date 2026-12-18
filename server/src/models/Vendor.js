import mongoose from 'mongoose';
import { VENDOR_STATUSES } from '../constants/enums.js';
import { CODE_PATTERN } from '../constants/limits.js';
import { text } from './fields.js';

const addressSchema = new mongoose.Schema(
  {
    line1: text({ required: true }),
    line2: text(),
    city: text({ required: true }),
    state: text({ required: true }),
    postalCode: text({ required: true }),
    country: text({ required: true }),
  },
  { _id: false },
);

// Required: identity (vendorCode, name, companyName), contact (email, phone) and the primary
// address. Optional: category and address.line2 (SPECIFICATION.md §3).
const vendorSchema = new mongoose.Schema(
  {
    vendorCode: text({ required: true, unique: true, uppercase: true, match: CODE_PATTERN }),
    name: text({ required: true }),
    companyName: text({ required: true }),
    email: text({ required: true, lowercase: true, maxlength: 254 }),
    phone: text({ required: true, maxlength: 30 }),
    category: text(),
    address: { type: addressSchema, required: true },
    status: { type: String, enum: VENDOR_STATUSES, default: 'ACTIVE', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true, toJSON: { versionKey: false } },
);

export const Vendor = mongoose.model('Vendor', vendorSchema);
