# VendorFlow — Specification

Derived from *VendorFlow Product & Engineering Specification v1.0 (18 Dec 2026)*, then amended by
two developer decision rounds and one Code0 architecture review (18 Dec 2026). All 23 decisions
are final (§11). The Code0 review requirements are listed as CR-xx (§12).

## 1. Product

VendorFlow centralizes procurement for small and medium businesses that currently use
spreadsheets and email. It addresses fragmented supplier records, unauthorized purchases,
inaccurate inventory, untracked deliveries and weak auditability.

### Roles

| Role | Code | Responsibility |
|---|---|---|
| Administrator | `ADMIN` | Manage users (create, role, status) and all operational records |
| Procurement Officer | `PROCUREMENT_OFFICER` | Vendors, products, draft POs, ordering, receiving. May approve or reject POs below ₹50,000 created by another user (D-03) |
| Approver | `APPROVER` | Approve or reject POs. Read-only on everything else |

### Scope

| Priority | Features |
|---|---|
| P0 (mandatory) | Authentication, RBAC, user administration, vendor/product management, purchase orders, state machine, approvals, ordering, receiving, inventory, dashboard, audit logs, automated tests, search, filtering, pagination, seeded demo accounts, MongoDB replica set and transactions |
| P2 (only if time remains after Phase 14 is green) | CSV export, dark mode, email notifications, PDF PO export |
| Out of scope | See §10 |

## 2. Architecture

Browser -> React/Vite SPA (Vercel) -> HTTPS REST `/api/v1` -> Express 5 (Render) -> routes ->
auth/RBAC/validation middleware -> controllers -> services -> Mongoose -> MongoDB Atlas (replica set).

| Layer | Stack |
|---|---|
| Frontend | JS ES modules, React, Vite, Tailwind, shadcn/ui (JS mode), Lucide, React Router, TanStack Query, Axios, React Hook Form, Zod, Recharts |
| Backend | Node.js LTS, Express 5, Mongoose, jsonwebtoken, bcrypt, Zod, Pino, Helmet, CORS, express-rate-limit |
| Quality | Vitest, Supertest, mongodb-memory-server (`MongoMemoryReplSet`), ESLint, Prettier, OpenAPI (static YAML), GitHub Actions |
| Deployment | Vercel (client), Render (server), MongoDB Atlas (replica set) |
| Repository | npm workspaces (`client`, `server`), one committed root lockfile, `.nvmrc` with a Node LTS version compatible with all dependencies (chosen and recorded in Prompt 1) (D-17) |

### Cross-cutting infrastructure

- **Replica set (D-08, D-21):** Atlas in production; Atlas or a local `mongod --replSet` in
  development; `MongoMemoryReplSet` in tests. At startup, `server.js` runs `hello`. If the response
  has neither `setName` (replica set) nor `msg: 'isdbgrid'` (mongos), the process exits with
  `CONFIG_ERROR: MongoDB must be a replica set to support transactions`.
- **Transaction helper (D-08):** `runInTransaction(fn)` starts a session, runs
  `session.withTransaction(() => fn(session))` (which retries on `TransientTransactionError` and
  `UnknownTransactionCommitResult`), ends the session in `finally`, and returns `fn`'s result.
  Every service mutation and its ActivityLog insert run inside it. Every operation receives
  `session` explicitly (CR-15). `fn` must be retry-safe (CR-16).
- **Eligibility lock (D-13, CR-14):** `lockEligibleVendorAndProducts(session, vendorId, productIds)`
  does a conditional `findOneAndUpdate` per document, inside the transaction:
  vendor `{_id, status: 'ACTIVE'}` and each product `{_id, isActive: true, vendorId}`, each with
  `{$inc: {__v: 1}}`. If any document does not match, it gives 422 (`VENDOR_ARCHIVED` /
  `PRODUCT_INVALID`). Because archive and restore also write those documents, a concurrent
  archive and procurement action hit a write conflict. One retries, and on retry it sees the
  committed state, so the two operations are serialized. A plain read would not do this, because
  reads inside a transaction see a snapshot. Side effect: two concurrent POs for the same vendor
  also serialize through retry, which is acceptable at this scale.
- **Proxy trust (CR-11):** `app.set('trust proxy', env.TRUST_PROXY)` uses the hop count of the
  real topology. The Render value is confirmed during the skeleton smoke test (Phase 1) by
  comparing `req.ip` with the client IP. Never `true`.
- **Security headers:** Helmet on the API; a CSP for the SPA through `vercel.json` (CR-09);
  CORS from the `CORS_ORIGINS` allowlist (CR-10).
- **Test DB (CR-18):** one `MongoMemoryReplSet` per test run; `await Model.init()` for every model
  before the tests; clear with `deleteMany({})` between tests (never drop collections, so unique
  indexes survive); integration test files run with file parallelism disabled.

## 3. Data model: five domain collections + `counters`

All collections have `timestamps`. References are `ObjectId`. Money and quantities are
non-negative safe integers; money is in paise. Limits are in §9.

| Collection | Fields | Indexes |
|---|---|---|
| User | name, email (unique, trimmed and lowercased), passwordHash (`select: false`, removed in `toJSON`), role enum, **status** `PENDING`/`ACTIVE`/`DEACTIVATED` (CR-01), **isDemoAccount** (bool, default false, set only by the seed) | email unique |
| Vendor | vendorCode (unique, uppercased), name, companyName, email, phone, category, address {line1, line2, city, state, postalCode, country}, status `ACTIVE`/`ARCHIVED`, createdBy | vendorCode unique; status |
| Product | sku (unique, uppercased), name, description, category, **vendorId (immutable after creation, CR-23)**, unitPricePaise, **taxRateBps** (D-01), stockQuantity, reorderLevel, unit, isActive | sku unique; vendorId; category |
| PurchaseOrder | poNumber (unique), vendorId, items[], subtotalPaise, taxPaise, totalPaise, status, createdBy, approvedBy, approvedAt, rejectedBy, rejectedAt, rejectionReason, orderedBy, orderedAt, expectedDeliveryDate, notes, receipts[], `__v` (exposed to clients as `version`) | poNumber unique; status+createdAt; vendorId+createdAt |
| ActivityLog | actorId, action, entityType, entityId, metadata, createdAt | entityType+entityId+createdAt; createdAt |
| Counter (D-09) | `_id` (string), `seq` (integer) | `_id` |

**Required and optional fields (Phase 2; Phase 4 validators must match):**

| Collection | Required | Optional (with default) |
|---|---|---|
| User | name, email, passwordHash, role | status (`PENDING`), isDemoAccount (`false`) |
| Vendor | vendorCode, name, companyName, email, phone, address.{line1, city, state, postalCode, country}, createdBy | category, address.line2, status (`ACTIVE`) |
| Product | sku, name, category, vendorId, unitPricePaise, taxRateBps, unit | description, stockQuantity (`0`), reorderLevel (`0`), isActive (`true`) |
| PurchaseOrder | poNumber, vendorId, items (1–100), subtotalPaise, taxPaise, totalPaise, createdBy | status (`DRAFT`), approval/rejection/order fields, expectedDeliveryDate, notes, receipts |
| ActivityLog | actorId, action, entityType, entityId | metadata (`{}`) |

The schema has no tax-registration (GSTIN) field and none is added.

**PO item (embedded):** productId, productName, sku, unit, orderedQuantity, receivedQuantity
(default 0), unitPricePaise, taxRateBps, lineSubtotalPaise, lineTaxPaise, lineTotalPaise. The
item snapshots name, sku, unit, price and tax rate (D-14).

**Receipt (embedded, D-07):** idempotencyKey (UUID), lines (normalized: sorted by productId
string, each `{productId, quantity}`), statusAfter, receivedBy, receivedAt.

**Counter documents:**
- `po-<YYYY>`: PO numbering. Inside the PO-create transaction,
  `findOneAndUpdate({_id: 'po-<YYYY>'}, {$inc: {seq: 1}}, {upsert: true, returnDocument: 'after', session})`
  produces `PO-<YYYY>-<seq zero-padded to 6>`, where YYYY is the current year in Asia/Kolkata.
  The sequence restarts each year. An aborted create rolls back its increment (CR-19).
- `user-admin-guard`: a serialization point for role and status changes (CR-02); see
  BUSINESS_RULES.md §6.

**Stock (D-10):** `stockQuantity` can be set (default 0) only at product creation. After that,
only receiving changes it. The 1,000,000,000 limit applies to initial stock only; receiving may
take stock past it, but stock must always stay a non-negative safe integer, so the receive
service must guard against overflow (BUSINESS_RULES.md §5, step 5).

**ActivityLog** is append-only: no update or delete path exists. It records `createdAt` only
(no `updatedAt`). Metadata is built from an
allowlist for each action and never contains passwords, hashes, tokens or request bodies (D-20, CR-12).

## 4. Procurement workflow

Vendor -> products -> draft PO -> submit -> approve -> order -> receive (partial or full) ->
inventory updated. The transition table and its rules are in BUSINESS_RULES.md §2.

**Availability (CR-20, CR-21):** archiving a vendor does **not** change its products. A product
is *orderable* when `isActive` is true **and** its vendor is `ACTIVE`. Only orderable products
can go into a PO or be ordered. Products that are not orderable still show their physical stock
in inventory.

## 5. Authorization matrix

| Action | ADMIN | OFFICER | APPROVER |
|---|---|---|---|
| View vendors, products, POs, inventory, dashboard, activity logs | Yes | Yes | Yes |
| Create/edit/archive/restore vendors and products | Yes | Yes | No |
| Create PO | Yes | Yes | No |
| Edit/submit/cancel draft (D-12) | Creator or any Admin | Creator only | No |
| Approve/reject (D-03) | Yes, not own | Only total < ₹50,000, not own | Yes, not own |
| Place order, receive | Yes | Yes | No |
| List users, create user, change role/status | Yes (not self, CR-03) | No | No |

On every protected request the user is loaded from the DB. If the user is missing or not
`ACTIVE`, the result is 401. The role checked is the **current** role in the DB.

## 6. Authentication and demo access

- **Tokens (D-05, CR-08):** JWT signed and verified with HS256 only, payload `{ sub }`, **2 h
  expiry**, sent as `Authorization: Bearer`. No refresh tokens. `JWT_SECRET` must be at least 32
  characters (for example `openssl rand -base64 48`), and startup rejects the `.env.example`
  placeholder.
- **localStorage limitation (documented in the README):** any script running on the client origin
  can read the token, so an XSS bug would allow token theft for up to 2 h. Mitigations: React
  escaping, no `dangerouslySetInnerHTML`, no third-party scripts, a CSP, the short expiry, and the
  status check on every request.
- **Logout:** the client discards the token. There is no server revocation.
- **Passwords (CR-04):** at least 12 characters and at most 72 UTF-8 bytes
  (`Buffer.byteLength(pw, 'utf8') <= 72`), because bcrypt ignores bytes beyond 72. bcrypt cost ≥ 10.
- **Login (CR-06, CR-07):** look up the user by normalized email. If there is no user, compare
  against a fixed dummy hash, so both paths cost the same. A wrong password or unknown email
  gives 401 `INVALID_CREDENTIALS` with an identical body. Only after the password verifies:
  `PENDING` gives 403 `ACCOUNT_PENDING`, `DEACTIVATED` gives 403 `ACCOUNT_DEACTIVATED`, and
  `ACTIVE` returns the token.
- **Registration (D-04, CR-06):** returns 403 `REGISTRATION_DISABLED` unless
  `REGISTRATION_ENABLED=true` (default `false`; `false` in production). When enabled it always
  hashes the password and responds **202** with the same generic message whether or not the
  email already exists. A new email creates a `PENDING` `PROCUREMENT_OFFICER`; an existing one
  is left unchanged. The client shows the register link only when `GET /health` reports
  `registrationEnabled: true`.
- **Rate limiting (CR-05):** login and register each have their own per-IP limit. The window and
  maximum come from env, with defaults of 10 requests / 15 min for login and 5 / hour for
  register. Responses are 429 `RATE_LIMITED`.
- **Admin user creation (D-04):** `POST /users` `{name, email, password, role}` creates an
  `ACTIVE` user and is audited. It returns 409 for a duplicate email, which is acceptable because
  only an Admin can call it. UI: an "Add user" dialog on `/settings/users`.
- **Demo accounts (D-06):** the seed creates the synthetic users admin, officer, officer2 and
  approver, all `ACTIVE` with `isDemoAccount=true`, with passwords from env. **Published:**
  officer, officer2 and approver. **Private:** admin. Any role or status change to an
  `isDemoAccount` user gives 403 `PROTECTED_ACCOUNT`, in every environment. The README states
  that the demo is shared: data is synthetic, visible to and editable by every visitor, and may
  be reseeded.

## 7. API (`/api/v1`): 36 endpoints

The PDF's 33, plus `POST /users` (D-04) and `PATCH /products/:id/restore` (D-11).

| Module | # | Method & path | Roles | Notes |
|---|---|---|---|---|
| Auth | 4 | POST /auth/register | public | 202 generic; rate limited; `role`/`status` fields give 400 |
| | | POST /auth/login | public | rate limited |
| | | GET /auth/me | any | |
| | | POST /auth/logout | any | client-side only |
| Users | 4 | GET /users | ADMIN | paginated; search name/email; filters role, status |
| | | POST /users | ADMIN | creates an ACTIVE user |
| | | PATCH /users/:id/role | ADMIN | `{role}`; self, last-admin and demo guards |
| | | PATCH /users/:id/status | ADMIN | `{status: ACTIVE \| DEACTIVATED}`; same guards |
| Vendors | 6 | GET /vendors · GET /vendors/:id | any | search name/companyName/vendorCode; filters status, category |
| | | POST /vendors · PATCH /vendors/:id | ADMIN, OFFICER | |
| | | PATCH /vendors/:id/archive · /restore | ADMIN, OFFICER | archive does not cascade to products |
| Products | 7 | GET /products/low-stock | any | registered before `/:id`; orderable products with `stockQuantity <= reorderLevel` |
| | | GET /products · GET /products/:id | any | search name/sku; filters vendorId, category, isActive, `orderable` |
| | | POST /products | ADMIN, OFFICER | optional `stockQuantity`; vendor must be ACTIVE |
| | | PATCH /products/:id | ADMIN, OFFICER | `stockQuantity` and `vendorId` give 400 |
| | | PATCH /products/:id/archive | ADMIN, OFFICER | |
| | | PATCH /products/:id/restore | ADMIN, OFFICER | 422 if the vendor is archived |
| Purchase orders | 10 | GET /purchase-orders · GET /purchase-orders/:id | any | filters status, vendorId, createdBy, createdFrom/To |
| | | POST /purchase-orders | ADMIN, OFFICER | |
| | | PATCH /purchase-orders/:id | creator or ADMIN | drafts only; requires `version` |
| | | POST …/:id/submit · /cancel | creator or ADMIN | |
| | | POST …/:id/approve · /reject | §5 | reject requires `reason` |
| | | POST …/:id/order | ADMIN, OFFICER | rechecks eligibility |
| | | POST …/:id/receive | ADMIN, OFFICER | requires `idempotencyKey` |
| System | 5 | GET /dashboard/summary · /procurement-trends | any | §9a |
| | | GET /activity-logs | any | paginated, newest first; filters entityType, entityId, actorId, action |
| | | GET /health | public | Liveness: always 200 while the process runs; `{ status: 'ok' \| 'degraded', db: 'up' \| 'down', registrationEnabled }` |
| | | GET /ready | public | Readiness: 200 `{ status: 'ready' }` when a DB ping succeeds, otherwise 503 `SERVICE_UNAVAILABLE` |
| **Total** | **36** | | | |

Pagination: `page` 1–10,000 (default 1); `limit` 1–100 (default 20). Response
`data: { items, page, limit, total }`. Sort is allowlisted per resource. Repeat archive or restore
gives 409 `INVALID_STATE`.

## 8. Status codes and error codes (D-15)

| HTTP | When | Codes |
|---|---|---|
| 200 / 201 | Success / created | |
| 202 | Registration accepted (generic, CR-06) | |
| 400 | Malformed body/query/params; Zod failure; unknown or immutable field; bad ObjectId | `VALIDATION_ERROR`, `INVALID_ID` |
| 401 | No, invalid or expired token; user missing or not ACTIVE; bad credentials | `UNAUTHENTICATED`, `INVALID_CREDENTIALS` |
| 403 | Authenticated but not permitted | `FORBIDDEN`, `SELF_APPROVAL`, `APPROVAL_LIMIT_EXCEEDED`, `SELF_CHANGE_FORBIDDEN`, `PROTECTED_ACCOUNT`, `REGISTRATION_DISABLED`, `ACCOUNT_PENDING`, `ACCOUNT_DEACTIVATED` |
| 404 | Resource not found | `NOT_FOUND` |
| 409 | Unique conflict; invalid transition or state; stale draft version; idempotency key reuse; last admin | `DUPLICATE`, `INVALID_TRANSITION`, `INVALID_STATE`, `STALE_VERSION`, `IDEMPOTENCY_KEY_REUSED`, `LAST_ADMIN` |
| 422 | Valid shape but breaks a data-dependent business rule | `VENDOR_ARCHIVED`, `PRODUCT_INVALID`, `OVER_RECEIPT`, `AMOUNT_OUT_OF_RANGE`, `INVALID_DELIVERY_DATE` |
| 429 | Rate limited | `RATE_LIMITED` |
| 500 | Unexpected | `INTERNAL_ERROR` (no stack trace or internals in production) |
| 503 | Database unavailable (`GET /ready` only) | `SERVICE_UNAVAILABLE` |

## 9. Input limits (D-22)

| Field | Limit |
|---|---|
| orderedQuantity, received quantity | integer 1–1,000,000 |
| unitPricePaise | integer 0–1,000,000,000 (₹1 crore) |
| taxRateBps | integer 0–10,000 |
| initial stockQuantity, reorderLevel | integer 0–1,000,000,000 |
| PO lines / receipt lines | 1–100, unique productIds |
| Names, codes, category, unit | trimmed, 1–120 chars; vendorCode and SKU `^[A-Z0-9-]{2,30}$` after uppercasing |
| notes, description | ≤ 1,000 chars |
| rejection reason | trimmed, 3–500 chars |
| search `q` | 1–100 chars, regex-escaped |
| page / limit | 1–10,000 / 1–100 |
| password | 12 chars to 72 UTF-8 bytes |

Even within these limits a total can exceed `Number.MAX_SAFE_INTEGER` (100 × 10⁶ × 10⁹), so every
computed amount is checked and gives 422 `AMOUNT_OUT_OF_RANGE` if it is unsafe.

**Business timezone (D-23):** `Asia/Kolkata` for "today" (delivery date), PO-number year and
dashboard months. `expectedDeliveryDate` is an optional calendar date (`YYYY-MM-DD`). On draft
create or edit it must be ≥ today in IST, otherwise 422 `INVALID_DELIVERY_DATE`. It is not
checked at submit, approve, order or receive.

### 9a. Dashboard metrics (D-16, CR-25, CR-26)

These are **procurement commitments and goods received, not payments**. They must never be
labelled "spend", "paid" or "expenditure".

- **Committed procurement value** (tax-inclusive): Σ `totalPaise` of POs in APPROVED, ORDERED,
  PARTIALLY_RECEIVED or RECEIVED.
- **Received goods value** (tax-inclusive): Σ over items of
  `roundHalfUp(lineTotalPaise × receivedQuantity / orderedQuantity)`, computed in integers as
  `(2·lineTotal·received + ordered) div (2·ordered)`. A fully received line therefore contributes
  exactly `lineTotalPaise`, and a fully received PO contributes exactly `totalPaise`.
- **Pending approvals**: count of PENDING_APPROVAL. **Active vendors**: count of ACTIVE vendors.
- **Orderable products** and **low-stock count**: these count orderable products only (§4).
- **Status breakdown**: count of POs per status.
- **Procurement trends**: committed procurement value and PO count per IST calendar month, using
  `approvedAt`, for the last 6 months.
- **Recent purchase orders**: the latest 5 by `createdAt`, any status. **Recent activity**: the latest 5 logs.

## 10. Out of scope and known limitations (documented in the README)

Not to be built (CR-28): cancelling orders that have already been placed; short-closing a
partially received order; reopening rejected orders; inventory consumption or reduction;
purchase-splitting detection; advanced procurement-fraud prevention; refresh tokens;
multi-tenancy; payments; chatbot; microservices.

Known limitations:
- Stock only increases (through receiving) after the initial stock is set at creation. Products
  that are not orderable keep their physical stock visible.
- localStorage token storage is exposed to XSS (§6), and logout does not revoke JWTs.
- The public demo is shared, uses synthetic data, and may be reseeded.
- Render's free tier cold-starts after idling, so the first request can take tens of seconds.
- The in-memory rate limiter is per instance. Concurrent POs for the same vendor serialize
  through transaction retries.
- Single currency (INR). Tax rates are illustrative and not GST-compliant.

## 11. Decision register: all final

| ID | Decision | Status |
|---|---|---|
| D-01 | `Product.taxRateBps`, snapshotted into each PO line | APPROVED |
| D-02 | Per-line half-up tax in integer paise and basis points; safe-integer checks | APPROVED |
| D-03 | ADMIN and APPROVER approve or reject any eligible PO; OFFICER only below 5,000,000 paise and only POs created by another user; no self-approval or self-rejection for any role | APPROVED |
| D-04 | Registration off by default and off in production; when on, creates PENDING officers; Admin-only `POST /users` and its UI | MODIFIED, APPROVED |
| D-05 | Bearer JWT HS256, 2 h, no refresh tokens, localStorage XSS limitation documented, tokens never logged | MODIFIED, APPROVED |
| D-06 | Officer, officer2 and approver credentials published; admin private; seeded accounts protected; synthetic data; shared demo documented | MODIFIED, APPROVED |
| D-07 | UUID key scoped to the PO; normalized sorted lines stored and compared directly (no hash). Same key and payload gives the original result with no stock change; a different payload gives 409. Client keeps the key for unchanged retries and uses a new key for a changed receipt after reconciling | MODIFIED, APPROVED |
| D-08 | Every major mutation is atomic with its audit log through the shared helper (explicit session, retry-safe); startup fails without transaction support | APPROVED |
| D-09 | `counters` collection; `PO-YYYY-NNNNNN`; annual sequence in IST | APPROVED |
| D-10 | Optional non-negative initial stock at product creation only; later changes only through receiving | MODIFIED, APPROVED |
| D-11 | `PATCH /products/:id/restore` (blocked while the vendor is archived) | APPROVED |
| D-12 | Draft edit, submit and cancel: creator or Admin only | APPROVED |
| D-13 | Eligibility checked at draft create, edit, submit and order placement, through the eligibility lock; receiving is still allowed after archiving | MODIFIED, APPROVED |
| D-14 | Snapshot taken when lines are created or replaced; no silent re-pricing | APPROVED |
| D-15 | Status and error codes in §8 | APPROVED |
| D-16 | Committed procurement value and received goods value (both tax-inclusive); never presented as payments | APPROVED |
| D-17 | npm workspaces, pinned compatible Node LTS, Express 5, committed lockfile | APPROVED |
| D-18 | Planning files stay in place, README links to them; CLAUDE.md at the root | MODIFIED, APPROVED |
| D-19 | Both PDFs git-ignored by exact filename and kept locally | APPROVED |
| D-20 | All authenticated roles read activity logs; no sensitive authentication data in them | APPROVED |
| D-21 | Replica set mandatory; `MongoMemoryReplSet` for tests | APPROVED |
| D-22 | Input limits in §9; safe-integer money | APPROVED |
| D-23 | Delivery date ≥ today (IST) at draft create or edit only | APPROVED |

## 12. Code0 architecture review requirements (CR-xx)

From the developer's read-only Code0 review (18 Dec 2026), checked against these files. **New**
means these files did not cover it before; **fix** means it corrects an error in the earlier
plan; **existing** means it was already covered and has been confirmed.

| ID | Requirement | Type | Where |
|---|---|---|---|
| CR-01 | User `status` enum PENDING/ACTIVE/DEACTIVATED replaces `isActive`; `isDemoAccount` kept | new | §3 |
| CR-02 | Last-admin protection serialized via the `user-admin-guard` counter inside the transaction | new | BR doc §6 |
| CR-03 | No admin self-demotion or self-deactivation | existing | §5, BR doc §6 |
| CR-04 | Password 12 chars to 72 UTF-8 bytes | new | §6 |
| CR-05 | Rate-limit login **and** register | new (register) | §6 |
| CR-06 | No account enumeration: identical 401, dummy hash, generic 202 on register | new | §6 |
| CR-07 | Account-status errors only after the password verifies | new | §6 |
| CR-08 | JWT pinned to HS256; strong secret validated at startup | new | §6 |
| CR-09 | CSP on the deployed frontend | existing | §2 |
| CR-10 | CORS explicit allowlist | existing | §2 |
| CR-11 | Proxy trust matches the real topology, verified in the smoke test | existing, refined | §2 |
| CR-12 | No passwords, tokens or sensitive bodies in logs or audit metadata | existing, extended to audit | §3 |
| CR-13 | ObjectIds compared by value | new | CLAUDE.md |
| CR-14 | Archive versus procurement races prevented by the eligibility lock, not snapshot reads | new | §2 |
| CR-15 | Explicit session on every operation in a transaction | new | §2 |
| CR-16 | Transaction callbacks retry-safe | new | §2 |
| CR-17 | Redundant concurrency removed: transitions filter on `status` (no `__v` check); draft edits require the client `version`, otherwise 409 `STALE_VERSION`, and this is tested | fix | BR doc §2 |
| CR-18 | Tests: `deleteMany` not drop; await index init; integration files not parallel | new | §2 |
| CR-19 | `PO-YYYY-NNNNNN`, annual counter, IST | existing, refined | §3 |
| CR-20 | Vendor archive does not cascade to products | new | §4 |
| CR-21 | Products under archived vendors are not orderable, excluded from orderable metrics, and still visible in inventory | new | §4, §9a |
| CR-22 | Product restore blocked while its vendor is archived | fix (the earlier plan allowed it) | §7 |
| CR-23 | `vendorId` immutable after product creation | new | §3, §7 |
| CR-24 | Static routes registered before parameterized routes | new | §7 |
| CR-25 | Committed and received values both tax-inclusive; partial receipts reconcile to the total | fix (received value was pre-tax) | §9a |
| CR-26 | Committed statuses defined; recent POs = latest created, any status | existing, refined | §9a |
| CR-27 | Regression tests for the areas listed in the review | new | TESTING_PLAN.md §3 |
| CR-28 | Scope limitations documented rather than built | new | §10 |
