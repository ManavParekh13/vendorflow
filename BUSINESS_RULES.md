# VendorFlow — Business Rules

All 18 rules from the specification, with their wording unchanged. Each has an enforcement point,
an error, and the tests that prove it (IDs from TESTING_PLAN.md). D-xx and CR-xx refer to
SPECIFICATION.md §11–§12. All referenced decisions are approved.

## 1. Rules

| ID | Rule (verbatim) | Enforcement | Error | Tests |
|---|---|---|---|---|
| BR-01 | At least one product per PO. | Zod `items` 1–100 on create and on edit (when items are replaced) | 400 `VALIDATION_ERROR` | PO-08 |
| BR-02 | Positive integer quantities. | Zod integer 1–1,000,000 for ordered and received quantities (D-22) | 400 | PO-09, RCV-12 |
| BR-03 | Archived vendors cannot receive new orders. | Eligibility lock at draft create, edit, submit and order (D-13, CR-14) | 422 `VENDOR_ARCHIVED` | PO-10, VP-13 |
| BR-04 | All PO products must be active and belong to selected vendor. | Eligibility lock on every product: `isActive` and `vendorId` match; Zod rejects duplicate lines | 422 `PRODUCT_INVALID`; duplicates 400 | PO-11, PO-12, VP-10, VP-13 |
| BR-05 | Server computes totals; never trust client totals. | Strict Zod rejects total fields; `calculateTotals()` in the service | 400 on client totals | PO-01, PO-06 |
| BR-06 | Only drafts may be edited. | Conditional update `{_id, status: 'DRAFT', __v: version}` | 409 `INVALID_TRANSITION` / `STALE_VERSION` | PO-13, PO-14 |
| BR-07 | Only authorized roles may approve or reject. | RBAC middleware plus approval policy (D-03) | 403 `FORBIDDEN` | APR-05 |
| BR-08 | Orders totaling INR 50,000 or more require Approver or Admin. | Approval policy: OFFICER and `totalPaise >= 5_000_000` gives deny | 403 `APPROVAL_LIMIT_EXCEEDED` | APR-01, APR-02 |
| BR-09 | No self-approval. | Approval policy: `po.createdBy.equals(actor._id)` gives deny, for approve and reject, all roles | 403 `SELF_APPROVAL` | APR-03 |
| BR-10 | Rejection requires a reason. | Zod `reason`: trimmed, 3–500 chars | 400 | APR-04 |
| BR-11 | Received quantities cannot exceed ordered quantities. | Receive service checks `received + qty <= ordered` per line inside the transaction | 422 `OVER_RECEIPT` | RCV-04, RCV-05, RCV-09 |
| BR-12 | Inventory increases only through successful receiving (initial stock may be seeded). | Initial stock only at product creation, through the seed or `POST /products` (D-10). After that, only the receive service `$inc`s stock; PATCH rejects `stockQuantity` | 400 | VP-07, VP-09, RCV-01 |
| BR-13 | Reject invalid state transitions. | Central transition table plus a conditional write on `status` | 409 `INVALID_TRANSITION` | PO-04, PO-05, PO-16, PO-18, RCV-06 |
| BR-14 | Every major mutation creates an audit log. | The service inserts an ActivityLog in the same transaction as the mutation (D-08) | — | USR-01, USR-03, VP-01, VP-05, VP-11, PO-07, PO-18, APR-04, APR-06, RCV-12, RCV-11 (rollback) |
| BR-15 | Archive rather than hard-delete referenced records. | No DELETE routes; archive and restore for vendors and products; users are deactivated | — | VP-05, VP-10, VP-11 |
| BR-16 | Duplicate receiving requests must not increment stock twice. | Idempotency key per PO with the filter `receipts.idempotencyKey: {$ne: key}` (D-07) | 200 replay / 409 `IDEMPOTENCY_KEY_REUSED` | RCV-07, RCV-08, RCV-10 |
| BR-17 | Receiving, inventory and audit updates must be atomic. | One `runInTransaction`; no non-transactional fallback; startup requires a replica set (D-08) | — | RCV-11, SYS-02 |
| BR-18 | Historical PO prices remain unchanged. | Line snapshots; items immutable after DRAFT; no re-pricing at submit (D-14) | — | PO-07, PO-15 |

**Major mutations (BR-14)**, each audited in its own transaction: user create, role change and
status change; vendor create, update, archive and restore; product create (metadata includes the
initial stock), update, archive and restore; PO create, update, submit, cancel, approve, reject,
order and receive. Login and registration attempts are not audited; abuse is limited by rate limits.

## 2. State machine

| Current | Action | Next | Who |
|---|---|---|---|
| DRAFT | edit | DRAFT | creator or ADMIN (D-12) |
| DRAFT | submit | PENDING_APPROVAL | creator or ADMIN |
| DRAFT | cancel | CANCELLED | creator or ADMIN |
| PENDING_APPROVAL | approve | APPROVED | D-03 |
| PENDING_APPROVAL | reject | REJECTED | D-03 |
| APPROVED | order | ORDERED | ADMIN, OFFICER |
| ORDERED | receive | PARTIALLY_RECEIVED or RECEIVED | ADMIN, OFFICER |
| PARTIALLY_RECEIVED | receive | PARTIALLY_RECEIVED or RECEIVED | ADMIN, OFFICER |
| RECEIVED, REJECTED, CANCELLED | — | terminal | — |

There are no other transitions. Cancelling a placed order, short-closing and reopening are out of
scope (SPECIFICATION.md §10).

After each receipt, status is derived from cumulative quantities: if every line has
`receivedQuantity == orderedQuantity` the PO is RECEIVED, otherwise PARTIALLY_RECEIVED. A single
receipt can take ORDERED straight to RECEIVED.

**Concurrency control (CR-17).** Every action runs in `runInTransaction`:
- *Transitions* (submit, cancel, approve, reject, order, receive) use
  `findOneAndUpdate({_id, status: <expected>}, …, {session})`. Two concurrent transitions on one PO
  write the same document, so one gets a write conflict and retries. On retry the status no longer
  matches, giving 409 `INVALID_TRANSITION`. No `__v` check is needed.
- *Draft edit* requires the `version` the client loaded. The filter
  `{_id, status: 'DRAFT', __v: version}` with `$inc: {__v: 1}` means no match gives 409
  `STALE_VERSION` if the PO is still DRAFT, or 409 `INVALID_TRANSITION` if it is not. This stops
  the creator and an Admin from silently overwriting each other.
- *Eligibility* (create, edit, submit, order, product restore) uses the eligibility lock
  (SPECIFICATION.md §2), so a concurrent vendor or product archive serializes against it.

## 3. Money calculation (D-02, D-22)

```
lineSubtotal = orderedQuantity × unitPricePaise
lineTax      = (lineSubtotal × taxRateBps + 5000) div 10000      // half-up; BigInt
lineTotal    = lineSubtotal + lineTax
subtotal     = Σ lineSubtotal;  tax = Σ lineTax;  total = subtotal + tax
```

Intermediate products are computed in BigInt. Every stored value must satisfy
`Number.isSafeInteger`, otherwise 422 `AMOUNT_OUT_OF_RANGE`. Client totals are never accepted.

Worked example (from the spec): 20 × ₹2,500 at 18% gives subtotal 5,000,000, tax 900,000 and
total **5,900,000 paise (₹59,000)**. That is ≥ 5,000,000, so an Approver or Admin is required.
Rounding boundary: subtotal 1 paise at 5000 bps gives tax 1 (0.5 rounds up); at 4999 bps, tax 0.

**Snapshots (D-14):** when draft lines are created, or replaced (a PATCH that includes `items`
replaces all lines and re-snapshots them from the current products), each line copies
`productName`, `sku`, `unit`, `unitPricePaise` and `taxRateBps`. A PATCH without `items` keeps the
existing lines and totals. Submit never re-prices. After DRAFT, items are immutable.

## 4. Approval policy (D-03)

```
canApproveOrReject(actor, po):
  po.status == PENDING_APPROVAL                         else 409 INVALID_TRANSITION
  not po.createdBy.equals(actor._id)                    else 403 SELF_APPROVAL
  actor.role in {ADMIN, APPROVER}                       -> allow
  actor.role == OFFICER and po.totalPaise < 5_000_000   -> allow
  actor.role == OFFICER                                 -> 403 APPROVAL_LIMIT_EXCEEDED
```

The threshold uses the **tax-inclusive** `totalPaise`. Approve sets `approvedBy` and `approvedAt`.
Reject sets `rejectedBy`, `rejectedAt` and `rejectionReason`. The approver role, which cannot
create POs, can never trigger SELF_APPROVAL in practice, but the check applies to every role.

## 5. Ordering and receiving

**Order (D-13):** APPROVED becomes ORDERED in a transaction that runs the eligibility lock on the
vendor and every PO product. An archived vendor or inactive product gives 422. Sets `orderedBy`
and `orderedAt`. Audited.

**Receive (BR-11, BR-16, BR-17; D-07, D-08).** Request:
`{ idempotencyKey: uuid, lines: [{ productId, quantity }] }`, with 1–100 lines, unique
productIds and quantities 1–1,000,000. The server normalizes the lines (sorted by productId
string). Inside `runInTransaction`:

1. Load the PO with the session. If a receipt with this `idempotencyKey` exists: when its stored
   normalized lines equal the request's normalized lines (same length, same productId and quantity
   at each position), return **200** `{ replayed: true, receipt, purchaseOrder }` with no writes.
   The stored receipt, including `statusAfter`, is the original result. When they differ, return
   **409** `IDEMPOTENCY_KEY_REUSED`.
2. Status must be ORDERED or PARTIALLY_RECEIVED, otherwise 409 `INVALID_TRANSITION`.
3. Every productId must be a PO line (otherwise 422 `PRODUCT_INVALID`), and
   `receivedQuantity + qty <= orderedQuantity` (otherwise 422 `OVER_RECEIPT`).
4. `findOneAndUpdate({_id, status: <loaded>, 'receipts.idempotencyKey': {$ne: key}}, …)`
   increments each line's `receivedQuantity`, pushes the receipt and sets the derived status.
5. `$inc stockQuantity` on each product, with the session. The update filter includes
   `stockQuantity: {$lte: Number.MAX_SAFE_INTEGER - qty}`. If it matches nothing, the receipt
   fails with 422 `AMOUNT_OUT_OF_RANGE` and the whole transaction rolls back, so stock always
   stays a safe integer.
6. Insert the ActivityLog, with the session.

Any failure rolls everything back. Concurrent receipts on one PO write the same document. The
loser retries; on retry it either replays (same key) or fails the over-receipt check. Vendor or
product archiving after an order is placed does **not** block receiving.

**Client key handling (D-07):** the key is generated when the receive dialog opens and reused for
every retry of the *unchanged* submission (timeouts, network errors). If the user changes the
lines after an uncertain result, the client first refetches the PO to see whether the previous
key was recorded, then generates a new key.

Spec example: ordered 100, initial stock 25, receive 35 gives stock 60, outstanding 65, status
PARTIALLY_RECEIVED.

## 6. Users

- **Self-change (CR-03):** an Admin cannot change their own role or status: 403 `SELF_CHANGE_FORBIDDEN`.
- **Protected accounts (D-06):** any role or status change to an `isDemoAccount` user gives 403
  `PROTECTED_ACCOUNT`.
- **Last admin (CR-02):** role and status changes run in `runInTransaction`, which first does
  `findOneAndUpdate({_id: 'user-admin-guard'}, {$inc: {seq: 1}}, {upsert: true, session})`. Every
  such transaction writes that one document, so concurrent changes serialize: the loser retries
  and sees the committed state. Then, with the session, the actor is re-read: if they are no
  longer an ACTIVE ADMIN, the result is 403 `FORBIDDEN`. Next the change is applied and the
  active admins are counted. If the count is 0, abort with 409 `LAST_ADMIN`. This guards against two
  admins demoting or deactivating each other at the same moment.
- **Status values:** `PATCH /users/:id/status` accepts only `ACTIVE` or `DEACTIVATED`. Activating
  a PENDING user sets it to ACTIVE. `PENDING` cannot be set by an Admin.
- **Creation (D-04):** `POST /users` is ADMIN only and creates an ACTIVE user with the given role.
  Email is normalized and unique (409). Password follows CR-04. Audited.
- **Registration (D-04, CR-06):** disabled unless enabled (403). When enabled it returns a generic
  202; a new email gets a PENDING officer; a `role` or `status` field gives 400.

## 7. Vendors and products

- vendorCode and SKU are uppercased and unique (409 `DUPLICATE`).
- A product is created only under an ACTIVE vendor (422 `VENDOR_ARCHIVED`, using the eligibility
  lock on the vendor). `vendorId` and `stockQuantity` cannot be changed by PATCH (400).
- Vendor archive does not change products (CR-20). Products of an archived vendor are not
  orderable but keep their stock visible (CR-21).
- Product restore requires the vendor to be ACTIVE (lock on the vendor): otherwise 422
  `VENDOR_ARCHIVED` (CR-22).
- Archiving an archived record, or restoring an active one, gives 409 `INVALID_STATE`.
- Low stock: orderable and `stockQuantity <= reorderLevel`.
- Tax snapshot (D-01): each PO line copies `Product.taxRateBps` when the line is written.
