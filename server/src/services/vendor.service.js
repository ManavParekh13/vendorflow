import { Vendor } from '../models/index.js';
import { conflict, notFound } from '../utils/errors.js';
import { paginate, parseSort, searchFilter } from '../utils/query.js';
import { runInTransaction } from '../utils/transaction.js';
import { logActivity } from './activity.service.js';

const duplicate = (err) => {
  if (err.code === 11000) throw conflict('DUPLICATE', 'A vendor with this code already exists');
  throw err;
};

export function listVendors({ page, limit, q, status, category, sort }) {
  const filter = { ...searchFilter(q, ['name', 'companyName', 'vendorCode']) };
  if (status) filter.status = status;
  if (category) filter.category = category;
  return paginate(Vendor, filter, { page, limit, sort: parseSort(sort) });
}

export async function getVendor(id) {
  const vendor = await Vendor.findById(id).lean();
  if (!vendor) throw notFound('Vendor');
  return vendor;
}

export const createVendor = (actor, data) =>
  runInTransaction(async (session) => {
    const [vendor] = await Vendor.create([{ ...data, createdBy: actor._id }], { session });
    await logActivity(session, {
      actorId: actor._id,
      action: 'VENDOR_CREATED',
      entityType: 'Vendor',
      entityId: vendor._id,
      metadata: { vendorCode: vendor.vendorCode, name: vendor.name },
    });
    return vendor.toJSON();
  }).catch(duplicate);

export const updateVendor = (actor, id, changes) =>
  runInTransaction(async (session) => {
    const vendor = await Vendor.findOneAndUpdate(
      { _id: id },
      { $set: changes },
      { session, returnDocument: 'after', runValidators: true },
    );
    if (!vendor) throw notFound('Vendor');
    await logActivity(session, {
      actorId: actor._id,
      action: 'VENDOR_UPDATED',
      entityType: 'Vendor',
      entityId: vendor._id,
      metadata: { fields: Object.keys(changes) },
    });
    return vendor.toJSON();
  });

// Archive does not cascade to products (CR-20); they simply stop being orderable.
const setStatus = (actor, id, from, to, action) =>
  runInTransaction(async (session) => {
    const vendor = await Vendor.findOneAndUpdate(
      { _id: id, status: from },
      { $set: { status: to }, $inc: { __v: 1 } },
      { session, returnDocument: 'after' },
    );
    if (!vendor) {
      if (await Vendor.exists({ _id: id }).session(session)) {
        throw conflict('INVALID_STATE', `Vendor is not ${from.toLowerCase()}`);
      }
      throw notFound('Vendor');
    }
    await logActivity(session, {
      actorId: actor._id,
      action,
      entityType: 'Vendor',
      entityId: vendor._id,
      metadata: { vendorCode: vendor.vendorCode },
    });
    return vendor.toJSON();
  });

export const archiveVendor = (actor, id) =>
  setStatus(actor, id, 'ACTIVE', 'ARCHIVED', 'VENDOR_ARCHIVED');
export const restoreVendor = (actor, id) =>
  setStatus(actor, id, 'ARCHIVED', 'ACTIVE', 'VENDOR_RESTORED');
