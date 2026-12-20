import mongoose from 'mongoose';

// `po-<YYYY>` (PO numbers, D-09) and `user-admin-guard` (CR-02).
const counterSchema = new mongoose.Schema(
  { _id: { type: String, required: true }, seq: { type: Number, default: 0 } },
  { timestamps: true, versionKey: false },
);

export const Counter = mongoose.model('Counter', counterSchema);

// Create a counter outside any transaction before transactions upsert it: a duplicate-key race
// inside a transaction is not retried, a write conflict on an existing document is.
export const ensureCounter = (id) =>
  Counter.updateOne({ _id: id }, { $setOnInsert: { seq: 0 } }, { upsert: true }).catch((err) => {
    if (err.code !== 11000) throw err;
  });
