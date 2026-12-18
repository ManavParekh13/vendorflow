import mongoose from 'mongoose';

// `po-<YYYY>` (PO numbers, D-09) and `user-admin-guard` (CR-02).
const counterSchema = new mongoose.Schema(
  { _id: { type: String, required: true }, seq: { type: Number, default: 0 } },
  { timestamps: true, versionKey: false },
);

export const Counter = mongoose.model('Counter', counterSchema);
