import { Product, Vendor } from '../models/index.js';
import { notFound, unprocessable } from '../utils/errors.js';

// The eligibility lock (D-13, CR-14): a conditional write on each document inside the caller's
// transaction. A concurrent archive writes the same document, so the two serialize through a
// write conflict instead of both acting on a stale snapshot read.
export async function lockActiveVendor(session, vendorId) {
  const vendor = await Vendor.findOneAndUpdate(
    { _id: vendorId, status: 'ACTIVE' },
    { $inc: { __v: 1 } },
    { session, returnDocument: 'after' },
  );
  if (vendor) return vendor;
  if (await Vendor.exists({ _id: vendorId }).session(session)) {
    throw unprocessable('VENDOR_ARCHIVED', 'The vendor is archived');
  }
  throw notFound('Vendor');
}

export async function lockEligibleVendorAndProducts(session, vendorId, productIds) {
  const vendor = await lockActiveVendor(session, vendorId);
  const products = [];
  for (const productId of productIds) {
    const product = await Product.findOneAndUpdate(
      { _id: productId, isActive: true, vendorId },
      { $inc: { __v: 1 } },
      { session, returnDocument: 'after' },
    );
    if (!product) {
      throw unprocessable(
        'PRODUCT_INVALID',
        'Every product must be active and belong to the selected vendor',
      );
    }
    products.push(product);
  }
  return { vendor, products };
}
