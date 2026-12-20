import { Product, PurchaseOrder } from '../models/index.js';
import { conflict, forbidden, notFound, unprocessable } from '../utils/errors.js';
import { runInTransaction } from '../utils/transaction.js';
import { logActivity } from './activity.service.js';
import { lockEligibleVendorAndProducts } from './eligibility.service.js';
import { APPROVAL_THRESHOLD_PAISE, assertTransition, receivedStatus } from './poPolicy.js';
import { transition } from './purchaseOrder.service.js';

async function loadPo(session, id) {
  const po = await PurchaseOrder.findById(id).session(session);
  if (!po) throw notFound('Purchase order');
  return po;
}

// BUSINESS_RULES.md §4 (D-03): status, then self-approval, then the officer threshold, which
// uses the tax-inclusive total.
function assertCanDecide(actor, po, action) {
  assertTransition(po.status, action);
  if (po.createdBy.equals(actor._id)) {
    throw forbidden('SELF_APPROVAL', 'You cannot approve or reject your own purchase order');
  }
  if (actor.role === 'PROCUREMENT_OFFICER' && po.totalPaise >= APPROVAL_THRESHOLD_PAISE) {
    throw forbidden(
      'APPROVAL_LIMIT_EXCEEDED',
      `Orders of ₹${(APPROVAL_THRESHOLD_PAISE / 100).toLocaleString('en-IN')} or more need an approver or admin`,
    );
  }
  if (!['ADMIN', 'APPROVER', 'PROCUREMENT_OFFICER'].includes(actor.role)) throw forbidden();
}

const VERBS = { approve: 'PO_APPROVED', reject: 'PO_REJECTED', order: 'PO_ORDERED' };

async function applyTransition(session, actor, po, action, extra, metadata) {
  const updated = await transition(session, po, action, extra);
  if (!updated) throw conflict('INVALID_TRANSITION', `Cannot ${action} this purchase order now`);
  await logActivity(session, {
    actorId: actor._id,
    action: VERBS[action],
    entityType: 'PurchaseOrder',
    entityId: po._id,
    metadata: { poNumber: po.poNumber, from: po.status, to: updated.status, ...metadata },
  });
  return updated.toJSON();
}

export const approvePurchaseOrder = (actor, id) =>
  runInTransaction(async (session) => {
    const po = await loadPo(session, id);
    assertCanDecide(actor, po, 'approve');
    return applyTransition(session, actor, po, 'approve', {
      approvedBy: actor._id,
      approvedAt: new Date(),
    });
  });

export const rejectPurchaseOrder = (actor, id, reason) =>
  runInTransaction(async (session) => {
    const po = await loadPo(session, id);
    assertCanDecide(actor, po, 'reject');
    return applyTransition(
      session,
      actor,
      po,
      'reject',
      { rejectedBy: actor._id, rejectedAt: new Date(), rejectionReason: reason },
      { reason },
    );
  });

// Placing the order re-checks eligibility under the lock (D-13).
export const orderPurchaseOrder = (actor, id) =>
  runInTransaction(async (session) => {
    const po = await loadPo(session, id);
    assertTransition(po.status, 'order');
    await lockEligibleVendorAndProducts(
      session,
      po.vendorId,
      po.items.map((i) => i.productId),
    );
    return applyTransition(session, actor, po, 'order', {
      orderedBy: actor._id,
      orderedAt: new Date(),
    });
  });

const sameLines = (stored, normalized) =>
  stored.length === normalized.length &&
  stored.every(
    (line, i) =>
      String(line.productId) === normalized[i].productId &&
      line.quantity === normalized[i].quantity,
  );

// BUSINESS_RULES.md §5. Everything runs in one transaction: PO, stock and audit commit together
// or not at all (BR-17). Concurrent receipts write the same PO document, so the loser retries and
// then either replays (same key) or fails the over-receipt check.
export function receivePurchaseOrder(actor, id, { idempotencyKey, lines }) {
  const normalized = [...lines].sort((a, b) =>
    a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0,
  );
  return runInTransaction(async (session) => {
    const po = await loadPo(session, id);

    const previous = po.receipts.find((r) => r.idempotencyKey === idempotencyKey);
    if (previous) {
      if (!sameLines(previous.lines, normalized)) {
        throw conflict(
          'IDEMPOTENCY_KEY_REUSED',
          'This receipt key was already used for different lines',
        );
      }
      return { replayed: true, receipt: previous.toObject(), purchaseOrder: po.toJSON() };
    }

    assertTransition(po.status, 'receive');
    const items = po.items.map((i) => i.toObject());
    const inc = {};
    for (const { productId, quantity } of normalized) {
      const index = items.findIndex((i) => String(i.productId) === productId);
      if (index === -1)
        throw unprocessable('PRODUCT_INVALID', 'A product is not on this purchase order');
      const item = items[index];
      if (item.receivedQuantity + quantity > item.orderedQuantity) {
        throw unprocessable(
          'OVER_RECEIPT',
          `Only ${item.orderedQuantity - item.receivedQuantity} more of ${item.sku} can be received`,
        );
      }
      item.receivedQuantity += quantity;
      inc[`items.${index}.receivedQuantity`] = quantity;
    }

    const statusAfter = receivedStatus(items);
    const receipt = {
      idempotencyKey,
      lines: normalized,
      statusAfter,
      receivedBy: actor._id,
      receivedAt: new Date(),
    };
    const updated = await PurchaseOrder.findOneAndUpdate(
      { _id: po._id, status: po.status, 'receipts.idempotencyKey': { $ne: idempotencyKey } },
      { $inc: inc, $set: { status: statusAfter }, $push: { receipts: receipt } },
      { session, returnDocument: 'after', runValidators: true },
    );
    if (!updated)
      throw conflict('INVALID_TRANSITION', 'The purchase order changed; reload and retry');

    for (const { productId, quantity } of normalized) {
      // The filter keeps stock a safe integer even past the initial-stock limit (D-10).
      const { matchedCount } = await Product.updateOne(
        { _id: productId, stockQuantity: { $lte: Number.MAX_SAFE_INTEGER - quantity } },
        { $inc: { stockQuantity: quantity } },
        { session },
      );
      if (matchedCount !== 1) {
        throw unprocessable('AMOUNT_OUT_OF_RANGE', 'Stock would exceed the supported range');
      }
    }

    await logActivity(session, {
      actorId: actor._id,
      action: 'PO_RECEIVED',
      entityType: 'PurchaseOrder',
      entityId: po._id,
      metadata: { poNumber: po.poNumber, idempotencyKey, lines: normalized, statusAfter },
    });
    const stored = updated.receipts.find((r) => r.idempotencyKey === idempotencyKey);
    return { replayed: false, receipt: stored.toObject(), purchaseOrder: updated.toJSON() };
  });
}
