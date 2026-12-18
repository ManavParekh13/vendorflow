import { Product, Vendor } from '../models/index.js';
import { conflict, notFound } from '../utils/errors.js';
import { parseSort, searchFilter } from '../utils/query.js';
import { runInTransaction } from '../utils/transaction.js';
import { logActivity } from './activity.service.js';
import { lockActiveVendor } from './eligibility.service.js';

const VENDOR_FIELDS = 'vendorCode name status';
export const LOW_STOCK = { $expr: { $lte: ['$stockQuantity', '$reorderLevel'] } };

const duplicate = (err) => {
  if (err.code === 11000) throw conflict('DUPLICATE', 'A product with this SKU already exists');
  throw err;
};

// Orderable = product active AND vendor ACTIVE (CR-21). Stock stays visible either way.
const decorate = (p) => {
  const vendor = p.vendorId;
  const orderable = p.isActive && vendor?.status === 'ACTIVE';
  return {
    ...p,
    vendorId: vendor?._id ?? p.vendorId,
    vendor,
    orderable,
    lowStock: orderable && p.stockQuantity <= p.reorderLevel,
  };
};

export const activeVendorIds = () => Vendor.distinct('_id', { status: 'ACTIVE' });

async function findPage(filter, { page, limit, sort }) {
  const [items, total] = await Promise.all([
    Product.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('vendorId', VENDOR_FIELDS)
      .lean(),
    Product.countDocuments(filter),
  ]);
  return { items: items.map(decorate), page, limit, total };
}

export async function listProducts({
  page,
  limit,
  q,
  vendorId,
  category,
  isActive,
  orderable,
  sort,
}) {
  const conditions = [searchFilter(q, ['name', 'sku'])];
  if (vendorId) conditions.push({ vendorId });
  if (category) conditions.push({ category });
  if (isActive !== undefined) conditions.push({ isActive });
  if (orderable !== undefined) {
    const ids = await activeVendorIds();
    conditions.push(
      orderable
        ? { isActive: true, vendorId: { $in: ids } }
        : { $or: [{ isActive: false }, { vendorId: { $nin: ids } }] },
    );
  }
  return findPage({ $and: conditions }, { page, limit, sort: parseSort(sort) });
}

export async function listLowStock({ page, limit }) {
  const filter = { isActive: true, vendorId: { $in: await activeVendorIds() }, ...LOW_STOCK };
  return findPage(filter, { page, limit, sort: { stockQuantity: 1, _id: 1 } });
}

export async function getProduct(id) {
  const product = await Product.findById(id).populate('vendorId', VENDOR_FIELDS).lean();
  if (!product) throw notFound('Product');
  return decorate(product);
}

export const createProduct = (actor, data) =>
  runInTransaction(async (session) => {
    await lockActiveVendor(session, data.vendorId);
    const [product] = await Product.create([data], { session });
    await logActivity(session, {
      actorId: actor._id,
      action: 'PRODUCT_CREATED',
      entityType: 'Product',
      entityId: product._id,
      metadata: { sku: product.sku, initialStock: product.stockQuantity },
    });
    return product.toJSON();
  }).catch(duplicate);

export const updateProduct = (actor, id, changes) =>
  runInTransaction(async (session) => {
    const product = await Product.findOneAndUpdate(
      { _id: id },
      { $set: changes },
      { session, returnDocument: 'after', runValidators: true },
    );
    if (!product) throw notFound('Product');
    await logActivity(session, {
      actorId: actor._id,
      action: 'PRODUCT_UPDATED',
      entityType: 'Product',
      entityId: product._id,
      metadata: { fields: Object.keys(changes) },
    });
    return product.toJSON();
  });

async function setActive(actor, id, isActive) {
  return runInTransaction(async (session) => {
    const existing = await Product.findById(id).session(session);
    if (!existing) throw notFound('Product');
    if (existing.isActive === isActive) {
      throw conflict('INVALID_STATE', `Product is already ${isActive ? 'active' : 'archived'}`);
    }
    // Restoring under an archived vendor would create an unorderable "active" product (CR-22).
    if (isActive) await lockActiveVendor(session, existing.vendorId);
    const product = await Product.findOneAndUpdate(
      { _id: id, isActive: !isActive },
      { $set: { isActive }, $inc: { __v: 1 } },
      { session, returnDocument: 'after' },
    );
    if (!product) throw conflict('INVALID_STATE', 'Product state changed; reload and retry');
    await logActivity(session, {
      actorId: actor._id,
      action: isActive ? 'PRODUCT_RESTORED' : 'PRODUCT_ARCHIVED',
      entityType: 'Product',
      entityId: product._id,
      metadata: { sku: product.sku },
    });
    return product.toJSON();
  });
}

export const archiveProduct = (actor, id) => setActive(actor, id, false);
export const restoreProduct = (actor, id) => setActive(actor, id, true);
