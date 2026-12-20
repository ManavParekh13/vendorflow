import { Counter, PurchaseOrder } from '../models/index.js';
import { conflict, forbidden, notFound, unprocessable } from '../utils/errors.js';
import { calculateTotals, lineAmounts } from '../utils/money.js';
import { escapeRegex, parseSort } from '../utils/query.js';
import { istDate, istDayStart, istYear } from '../utils/time.js';
import { runInTransaction } from '../utils/transaction.js';
import { logActivity } from './activity.service.js';
import { lockEligibleVendorAndProducts } from './eligibility.service.js';
import { TRANSITIONS, assertTransition } from './poPolicy.js';

const USER_FIELDS = 'name role';
const USER_REFS = ['createdBy', 'approvedBy', 'rejectedBy', 'orderedBy', 'receipts.receivedBy'];

// Lean POs bypass toJSON, so expose __v as `version` here too (CR-17).
const present = ({ __v, vendorId, ...po }) => ({
  ...po,
  vendorId: vendorId?._id ?? vendorId,
  vendor: vendorId?._id ? vendorId : undefined,
  version: __v,
});

export async function getPurchaseOrder(id) {
  const po = await PurchaseOrder.findById(id)
    .populate('vendorId', 'vendorCode name status')
    .populate(USER_REFS.map((path) => ({ path, select: USER_FIELDS })))
    .lean();
  if (!po) throw notFound('Purchase order');
  return present(po);
}

export async function listPurchaseOrders({
  page,
  limit,
  q,
  status,
  vendorId,
  createdBy,
  createdFrom,
  createdTo,
  sort,
}) {
  const filter = {};
  if (q) filter.poNumber = { $regex: escapeRegex(q), $options: 'i' };
  if (status) filter.status = status;
  if (vendorId) filter.vendorId = vendorId;
  if (createdBy) filter.createdBy = createdBy;
  if (createdFrom || createdTo) {
    filter.createdAt = {};
    if (createdFrom) filter.createdAt.$gte = istDayStart(createdFrom);
    if (createdTo) filter.createdAt.$lt = new Date(istDayStart(createdTo).getTime() + 86_400_000);
  }
  const [items, total] = await Promise.all([
    PurchaseOrder.find(filter)
      .select('-receipts')
      .sort(parseSort(sort))
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('vendorId', 'vendorCode name status')
      .populate('createdBy', USER_FIELDS)
      .lean(),
    PurchaseOrder.countDocuments(filter),
  ]);
  return { items: items.map(present), page, limit, total };
}

function assertDeliveryDate(date) {
  if (date && date < istDate()) {
    throw unprocessable('INVALID_DELIVERY_DATE', 'Expected delivery date cannot be in the past');
  }
}

// Snapshot name, sku, unit, price and tax rate from the locked products (D-14).
function buildLines(items, products) {
  const byId = new Map(products.map((p) => [String(p._id), p]));
  return items.map(({ productId, orderedQuantity }) => {
    const p = byId.get(String(productId));
    return {
      productId: p._id,
      productName: p.name,
      sku: p.sku,
      unit: p.unit,
      orderedQuantity,
      unitPricePaise: p.unitPricePaise,
      taxRateBps: p.taxRateBps,
      ...lineAmounts(orderedQuantity, p.unitPricePaise, p.taxRateBps),
    };
  });
}

// PO-<IST year>-<6-digit sequence>; the increment rolls back with an aborted create (CR-19).
async function nextPoNumber(session, year) {
  const counter = await Counter.findOneAndUpdate(
    { _id: `po-${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session },
  );
  return `PO-${year}-${String(counter.seq).padStart(6, '0')}`;
}

// The counter must exist before concurrent transactions upsert it: a duplicate-key race inside a
// transaction is not retried, a write conflict on an existing document is.
const ensureCounter = (id) =>
  Counter.updateOne({ _id: id }, { $setOnInsert: { seq: 0 } }, { upsert: true }).catch((err) => {
    if (err.code !== 11000) throw err;
  });

export async function createPurchaseOrder(actor, { vendorId, items, expectedDeliveryDate, notes }) {
  assertDeliveryDate(expectedDeliveryDate);
  // One year for both steps, so a create spanning IST midnight uses the counter it ensured.
  const year = istYear();
  await ensureCounter(`po-${year}`);
  return runInTransaction(async (session) => {
    const { products } = await lockEligibleVendorAndProducts(
      session,
      vendorId,
      items.map((i) => i.productId),
    );
    const lines = buildLines(items, products);
    const [po] = await PurchaseOrder.create(
      [
        {
          poNumber: await nextPoNumber(session, year),
          vendorId,
          items: lines,
          ...calculateTotals(lines),
          createdBy: actor._id,
          expectedDeliveryDate,
          notes,
        },
      ],
      { session },
    );
    await logActivity(session, {
      actorId: actor._id,
      action: 'PO_CREATED',
      entityType: 'PurchaseOrder',
      entityId: po._id,
      metadata: { poNumber: po.poNumber, totalPaise: po.totalPaise },
    });
    return po.toJSON();
  });
}

// Drafts belong to their creator; any Admin may act on them too (D-12).
async function loadOwnedDraftAction(session, actor, id, action) {
  const po = await PurchaseOrder.findById(id).session(session);
  if (!po) throw notFound('Purchase order');
  if (actor.role !== 'ADMIN' && !po.createdBy.equals(actor._id)) {
    throw forbidden('FORBIDDEN', 'Only the creator or an admin can change this draft');
  }
  assertTransition(po.status, action);
  return po;
}

export async function updatePurchaseOrder(
  actor,
  id,
  { version, items, expectedDeliveryDate, notes },
) {
  if (expectedDeliveryDate) assertDeliveryDate(expectedDeliveryDate);
  return runInTransaction(async (session) => {
    const po = await loadOwnedDraftAction(session, actor, id, 'edit');
    const productIds = (items ?? po.items).map((i) => i.productId);
    const { products } = await lockEligibleVendorAndProducts(session, po.vendorId, productIds);

    const set = {};
    const unset = {};
    if (items) {
      set.items = buildLines(items, products);
      Object.assign(set, calculateTotals(set.items));
    }
    for (const [field, value] of Object.entries({ expectedDeliveryDate, notes })) {
      if (value === null) unset[field] = 1;
      else if (value !== undefined) set[field] = value;
    }

    const updated = await PurchaseOrder.findOneAndUpdate(
      { _id: id, status: 'DRAFT', __v: version },
      { $set: set, $unset: unset, $inc: { __v: 1 } },
      { session, returnDocument: 'after', runValidators: true },
    );
    if (!updated)
      throw conflict('STALE_VERSION', 'This draft was changed by someone else. Reload it.');

    await logActivity(session, {
      actorId: actor._id,
      action: 'PO_UPDATED',
      entityType: 'PurchaseOrder',
      entityId: po._id,
      metadata: { poNumber: po.poNumber, fields: [...Object.keys(set), ...Object.keys(unset)] },
    });
    return updated.toJSON();
  });
}

// Conditional write on the expected status: a concurrent transition hits a write conflict and,
// on retry, fails the status check (CR-17).
// The target status comes from the single transition table, never from the caller.
export const transition = (session, po, action, extra = {}) =>
  PurchaseOrder.findOneAndUpdate(
    { _id: po._id, status: po.status },
    { $set: { status: TRANSITIONS[action].to, ...extra } },
    { session, returnDocument: 'after' },
  );

async function draftTransition(actor, id, action, verb) {
  return runInTransaction(async (session) => {
    const po = await loadOwnedDraftAction(session, actor, id, action);
    // Submission re-checks eligibility; it never re-prices the snapshot (D-13, D-14).
    if (action === 'submit') {
      await lockEligibleVendorAndProducts(
        session,
        po.vendorId,
        po.items.map((i) => i.productId),
      );
    }
    const updated = await transition(session, po, action);
    if (!updated) throw conflict('INVALID_TRANSITION', `Cannot ${action} this purchase order now`);
    await logActivity(session, {
      actorId: actor._id,
      action: verb,
      entityType: 'PurchaseOrder',
      entityId: po._id,
      metadata: { poNumber: po.poNumber, from: po.status, to: updated.status },
    });
    return updated.toJSON();
  });
}

export const submitPurchaseOrder = (actor, id) =>
  draftTransition(actor, id, 'submit', 'PO_SUBMITTED');
export const cancelPurchaseOrder = (actor, id) =>
  draftTransition(actor, id, 'cancel', 'PO_CANCELLED');
