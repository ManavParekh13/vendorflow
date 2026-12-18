# VendorFlow — Testing Plan

No test results are recorded here until tests are actually run. The spec's figure of 61 was
illustrative. The approved decisions and the Code0 review (CR-27) brought the plan to **79** cases;
the Phase 10 gap analysis added 9 more (REG-01–07, CLI-02–03), and the Phase 11 audit 2 (SEC-01–02),
and Phase 12 one (SYS-04), for **91**.
Each one exists for a specific rule or risk; none were added to reach a number. One ID can contain
several closely related assertions (for example, all the invalid-state requests for one action).

## 1. Infrastructure (D-21, CR-18)

- **Runner:** Vitest in both workspaces. Server: Supertest against `app.js` (no listening port).
  Client: one unit file for money input and formatting.
- **DB:** one `MongoMemoryReplSet` (single node, wiredTiger) per run, started in global setup.
  A standalone memory server is not acceptable, because transactions need a replica set.
- **Indexes:** `await Promise.all(models.map(m => m.init()))` before the tests, so unique indexes
  exist and DUPLICATE tests can't pass or fail by accident.
- **Isolation:** `deleteMany({})` on every collection between tests; collections are never dropped.
  Integration files run with `fileParallelism: false`, because they share one database.
- **First run:** mongodb-memory-server downloads a mongod binary (~100 MB). CI caches it.
- **Fixtures:** deterministic factories in `server/tests/fixtures/` (users per role and status,
  vendors, products with known prices and tax, a PO in each state). No random values in assertions.
- **Time:** delivery-date, PO-year and trend tests inject or fake the clock, at IST boundaries.
- **Concurrency tests:** `Promise.all` of real requests, plus assertions on invariants (counts and
  stock), repeated over several iterations. VP-13 controls the transaction manually to make the
  interleaving deterministic.
- **Forced rollback:** `vi.spyOn(ActivityLog, 'create')` throws once inside the transaction. This
  is a non-transient error, so it is not retried.

## 2. Test cases

`U` = unit, `I` = integration.

### System (4)

| ID | T | Scenario | Expect |
|---|---|---|---|
| SYS-01 | I | `GET /api/v1/health` and `GET /api/v1/ready` with the DB connected and disconnected; unknown route | health always 200 (`db: down`, `status: degraded` when disconnected); ready 200 when connected, 503 `SERVICE_UNAVAILABLE` when disconnected; 404 error envelope |
| SYS-02 | U/I | Startup check against a DB without a replica set (standalone memory server or a stubbed `hello`) | throws `CONFIG_ERROR` with a clear message; the server does not listen |
| SYS-03 | U | Env validation: missing, short or placeholder `JWT_SECRET`; `TRUST_PROXY=true`; missing `CORS_ORIGINS` | each rejected with a named error |
| SYS-04 | I | Request with `X-Forwarded-For: 203.0.113.7` under `TRUST_PROXY=1` and `false` (added in Phase 12) | the request log's `ip` is the forwarded address only when the hop is trusted; the deploy smoke test relies on this field |

### Auth (13)

| ID | T | Scenario | Expect |
|---|---|---|---|
| AUTH-01 | I | Register with a new email (registration enabled) | 202 generic; user PENDING, PROCUREMENT_OFFICER; response has no `passwordHash` |
| AUTH-02 | I | Register with a `role` or `status` field | 400 |
| AUTH-03 | I | Register with an existing email (different case) | 202 with a body identical to AUTH-01; existing user unchanged; no second user |
| AUTH-04 | I | Register with `REGISTRATION_ENABLED` unset | 403 `REGISTRATION_DISABLED` |
| AUTH-05 | I | Password policy on register and `POST /users`: 11 chars; 12 chars; 72 bytes; 73 bytes using multi-byte chars (under 72 characters) | 400; ok; ok; 400 |
| AUTH-06 | I | Login as ACTIVE | 200; JWT header `alg: HS256`; payload only `sub`, `iat`, `exp`; `exp - iat = 7200` |
| AUTH-07 | I | Unknown email vs wrong password | identical 401 status and body (`INVALID_CREDENTIALS`); bcrypt compare called in both cases (spy) |
| AUTH-08 | I | PENDING and DEACTIVATED users with the correct password; the same users with a wrong password | 403 `ACCOUNT_PENDING` / `ACCOUNT_DEACTIVATED`; 401 `INVALID_CREDENTIALS` (no status leaked) |
| AUTH-09 | I | Token that is expired, malformed, `alg: none`, HS512-signed, or signed with another secret | 401 for each |
| AUTH-10 | I | Token of a user deactivated after issue; user whose role changed after issue | 401; the new role's permissions apply at once |
| AUTH-11 | I | Officer and approver call each `/users` endpoint | 403 |
| AUTH-12 | I | Login and register beyond their limits (low limits set in the test env) | 429 `RATE_LIMITED` for each, counted separately |
| AUTH-13 | I | Captured Pino output during register, login, an authenticated request and `POST /users` | contains no password, hash or JWT |

### Users (6)

| ID | T | Scenario | Expect |
|---|---|---|---|
| USR-01 | I | Admin `POST /users`; duplicate email; unknown role | 201 ACTIVE with that role, audited, can log in; 409; 400 |
| USR-02 | I | `GET /users` with page/limit/search/role/status filters; limit 101; unknown filter | correct page and total, no `passwordHash`; 400; 400 |
| USR-03 | I | Admin activates a PENDING user; changes a role; sets status to `PENDING` | 200 + audit each; 400 |
| USR-04 | I | Admin changes their own role or status | 403 `SELF_CHANGE_FORBIDDEN` |
| USR-05 | I | Two admins deactivate (and, in a second case, demote) each other concurrently, over several iterations | always ≥ 1 active admin; the losing request gets 409 `LAST_ADMIN`, 403 or 401 |
| USR-06 | I | Role or status change on an `isDemoAccount` user | 403 `PROTECTED_ACCOUNT`; user unchanged |

### Vendors / products (13)

| ID | T | Scenario | Expect |
|---|---|---|---|
| VP-01 | I | Officer creates a vendor | 201; ActivityLog written |
| VP-02 | I | Duplicate vendorCode (case-insensitive) | 409 `DUPLICATE` |
| VP-03 | I | Approver creates, edits, archives or restores a vendor or product | 403 |
| VP-04 | I | Vendor list: page/limit/search/filter; search `"(.*"` | correct page; treated as a literal string (no 500); over-limit or unknown filter gives 400 |
| VP-05 | I | Archive then restore a vendor; archive twice | statuses toggle with 2 audit logs; 409 `INVALID_STATE`; the vendor's products keep `isActive: true` |
| VP-06 | I | Malformed ObjectId; unknown id | 400; 404 |
| VP-07 | I | Create product with no stock, with stock 25, with -1 or 1.5, under an archived vendor | stock 0; stock 25 (in audit metadata); 400; 422 |
| VP-08 | I | Duplicate SKU (case-insensitive) | 409 |
| VP-09 | I | PATCH product with `stockQuantity` or `vendorId`; PATCH name and price | 400 with data unchanged; 200 + audit |
| VP-10 | I | Archive a product used in an existing PO | PO keeps its snapshot; product not orderable; cannot be added to a new PO (422) |
| VP-11 | I | Restore an archived product; restore while its vendor is archived; restore an active product; approver restores | 200 + audit; 422 `VENDOR_ARCHIVED`; 409; 403 |
| VP-12 | I | Products under an archived vendor | excluded from `orderable=true` and `/products/low-stock`; still listed with stock in `/products` |
| VP-13 | I | Eligibility lock: an open transaction locks the vendor and products, then a vendor or product archive is started; and the reverse order | archive completes only after the lock transaction commits; when archive commits first, the lock gives 422 |

### Purchase orders (18)

| ID | T | Scenario | Expect |
|---|---|---|---|
| PO-01 | U | Spec example 20 × 250,000 paise @ 1800 bps | 5,000,000 / 900,000 / 5,900,000 |
| PO-02 | U | Rounding: 1 paise @ 5000 and @ 4999 bps; multi-line totals | 1 and 0; tax = Σ line taxes |
| PO-03 | U | Computed amount above `MAX_SAFE_INTEGER` within the input limits | `AMOUNT_OUT_OF_RANGE` |
| PO-04 | U | Every allowed (status, action) pair | allowed |
| PO-05 | U | Every other pair (table-driven) | rejected |
| PO-06 | I | Client sends `totalPaise`, `subtotalPaise` or `taxPaise` | 400 |
| PO-07 | I | Create a draft | 201; lines snapshot name/sku/unit/price/`taxRateBps`; totals stored; `poNumber` = `PO-<IST year>-000001`, then `-000002`; audited |
| PO-08 | I | `items` empty; 101 lines | 400 |
| PO-09 | I | Quantity 0, -1, 1.5, "2", 1,000,001 | 400 |
| PO-10 | I | Archived vendor at create, edit, submit and order | 422 `VENDOR_ARCHIVED` at each |
| PO-11 | I | Product of another vendor; inactive product (at create, and at submit after archiving) | 422 `PRODUCT_INVALID` |
| PO-12 | I | Duplicate product lines | 400 |
| PO-13 | I | Edit draft: creator replaces items (re-snapshotted, totals recomputed); creator edits notes only (lines unchanged); admin edits; another officer edits | 200; 200; 200; 403 |
| PO-14 | I | Edit with a stale `version`; without `version`; edit a PENDING_APPROVAL PO | 409 `STALE_VERSION`; 400; 409 `INVALID_TRANSITION` |
| PO-15 | I | Product price and tax change after the draft line was written; submit; change again after submit | submit does not re-price; PO lines and totals unchanged throughout |
| PO-16 | I | Submit and cancel by creator, admin and another officer; on terminal POs; two concurrent submits; two concurrent creates | 200/200/403; 409; exactly one 200; distinct consecutive numbers |
| PO-17 | I | `expectedDeliveryDate` yesterday (IST), today (IST), absent; receiving a PO whose date has since passed | 422 `INVALID_DELIVERY_DATE`; 201; 201; receive allowed |
| PO-18 | I | Officer orders an APPROVED PO; order from DRAFT, PENDING_APPROVAL, REJECTED, ORDERED; approver orders | 200 ORDERED with `orderedBy`/`orderedAt` and audit; 409 each; 403 |

### Approvals (6)

| ID | T | Scenario | Expect |
|---|---|---|---|
| APR-01 | I | Total 4,999,999; officer who is not the creator approves | 200 |
| APR-02 | I | Total exactly 5,000,000: officer approves; officer rejects; approver approves | 403 `APPROVAL_LIMIT_EXCEEDED`; 403; 200 |
| APR-03 | I | Creator (admin, and in another case an officer) approves or rejects their own PO | 403 `SELF_APPROVAL` |
| APR-04 | I | Reject without a reason, with whitespace only, with a valid reason | 400; 400; 200 REJECTED, reason stored, audited |
| APR-05 | I | Approver creates a PO, orders or receives | 403 |
| APR-06 | I | Approve sets `approvedBy`/`approvedAt` and audit; approve again; concurrent approve + reject | 200; 409; exactly one succeeds |

### Receiving / inventory (13)

| ID | T | Scenario | Expect |
|---|---|---|---|
| RCV-01 | I | Spec example: ordered 100, stock 25, receive 35 | stock 60, outstanding 65, PARTIALLY_RECEIVED |
| RCV-02 | I | Receive everything from ORDERED in one call | RECEIVED; receipt `statusAfter` RECEIVED |
| RCV-03 | I | Several partials summing to the ordered quantity | RECEIVED; stock = initial + ordered |
| RCV-04 | I | Single receipt above the ordered quantity | 422 `OVER_RECEIPT`; PO and stock unchanged |
| RCV-05 | I | Cumulative receipts above the ordered quantity | 422 on the excess call only |
| RCV-06 | I | Receive on APPROVED, RECEIVED or CANCELLED | 409 |
| RCV-07 | I | Same key, same lines in a different order | 200 `replayed: true`, original receipt; stock incremented once |
| RCV-08 | I | Same key, different quantities or products | 409 `IDEMPOTENCY_KEY_REUSED`; nothing changed |
| RCV-09 | I | Concurrent receipts, different keys, each for the full remaining quantity | exactly one succeeds; stock and `receivedQuantity` correct |
| RCV-10 | I | Concurrent identical requests with the same key | both 200 (one replayed); stock incremented once; one receipt stored |
| RCV-11 | I | Forced failure in the audit insert after the stock `$inc` | 500; stock, PO, receipts and logs all unchanged |
| RCV-12 | I | Successful receipt is audited; product not on the PO; quantity 0; duplicate lines; key not a UUID | log present; 422; 400; 400; 400 |
| RCV-13 | I | Vendor and product archived after the order was placed, then receive | 200; stock increases |

### Activity logs (2)

| ID | T | Scenario | Expect |
|---|---|---|---|
| ACT-01 | I | `GET /activity-logs` as each role, with entityType/entityId/actorId/action filters, pagination; unknown filter | 200 newest first, correct filtering and total, actor shown as name/role only; 400 |
| ACT-02 | I | Logs after user create, role change and login | metadata has no password, `passwordHash` or token |

### Dashboard (4)

| ID | T | Scenario | Expect |
|---|---|---|---|
| DSH-01 | I | Summary on fixture data | active vendors, orderable products (excluding archived-vendor and inactive products), low-stock, pending approvals and status breakdown match the fixture |
| DSH-02 | I | Monetary: POs in every status; one partial receipt with odd quantities; one full receipt | committed = Σ total of APPROVED/ORDERED/PARTIALLY_RECEIVED/RECEIVED only; received value uses half-up pro-rating; a fully received PO adds exactly `totalPaise` |
| DSH-03 | I | Trends where `approvedAt` = 2026-11-30T19:00Z (1 Dec IST) | counted in December |
| DSH-04 | I | Recent POs; empty DB | latest 5 by `createdAt`, any status; zeros and empty arrays with 200 |

### Client (3)

| ID | T | Scenario | Expect |
|---|---|---|---|
| CLI-01 | U | Rupee input to paise and back: `"12.5"`, `"0.01"`, `"1,250.00"`, `"1.005"`, `"-1"`, `"abc"` | 1250; 1; 125000; invalid; invalid; invalid; formatting round-trips. No float arithmetic |
| CLI-02 | U | Client permission mirror: draft edit, self-approval, officer threshold at 4,999,999 / 5,000,000, order and receive by role and status | matches BUSINESS_RULES.md §4 (the UI hides what the API would refuse) |
| CLI-03 | U | `todayIst` at 2026-11-30T19:00Z and 18:29:59Z; calendar date stored as UTC midnight | 2026-12-01 and 2026-11-30; the date never shifts |

### Regression gaps (7), added in Phase 10

Found by comparing every business rule and route with the existing tests.

| ID | T | Scenario | Expect |
|---|---|---|---|
| REG-01 | I | Each of the 32 protected endpoints with no token and with a malformed token | 401 `UNAUTHENTICATED` on every one (guards a route added without `authenticate`) |
| REG-02 | I | Approver calls each of the 11 buyer-only routes with an empty body | 403 `FORBIDDEN` on every one, so the role check runs before validation |
| REG-03 | I | Two concurrent draft edits with the same `version` | one 200, one 409 `STALE_VERSION`; version +1 once; one `PO_UPDATED` log |
| REG-04 | I | The same idempotency key used on two different POs | the second is a new receipt (not a replay); stock rises by both quantities |
| REG-05 | I | PO create whose audit insert fails | 500; no PO; counter `seq` unchanged, so the next PO takes the next number |
| REG-06 | I | Approve whose audit insert fails | 500; PO still PENDING_APPROVAL with no `approvedBy`/`approvedAt`; a retry succeeds |
| REG-07 | I | Product renamed, unit changed and re-priced after a PO was drafted | PO line snapshot and totals unchanged |

### Audit regressions (2), added in Phase 11

From docs/SECURITY_AUDIT.md.

| ID | T | Scenario | Expect |
|---|---|---|---|
| SEC-01 | I | Admin creates a user; officer and approver read `/activity-logs` and the dashboard; admin reads the log | non-admins get the `USER_CREATED` entry without `email`; the admin sees it; the stored entry keeps it (F-02) |
| SEC-02 | U | Parse `client/vercel.json` | `script-src 'self'` only, `object-src` and `frame-ancestors 'none'`, `connect-src` self plus one https API origin, `nosniff`, and the SPA rewrite (F-01, F-03) |

**Total: 91** = SYS 4 + AUTH 13 + USR 6 + VP 13 + PO 18 + APR 6 + RCV 13 + ACT 2 + DSH 4 + CLI 3 + REG 7 + SEC 2.

## 3. Traceability

### Business rules

| BR | Tests |
|---|---|
| BR-01 | PO-08 |
| BR-02 | PO-09, RCV-12 |
| BR-03 | PO-10, VP-13 |
| BR-04 | PO-11, PO-12, VP-10, VP-13, REG-07 |
| BR-05 | PO-01, PO-06 |
| BR-06 | PO-13, PO-14, REG-03 |
| BR-07 | APR-05 |
| BR-08 | APR-01, APR-02 |
| BR-09 | APR-03 |
| BR-10 | APR-04 |
| BR-11 | RCV-04, RCV-05, RCV-09 |
| BR-12 | VP-07, VP-09, RCV-01 |
| BR-13 | PO-04, PO-05, PO-16, PO-18, RCV-06 |
| BR-14 | USR-01, USR-03, VP-01, VP-05, VP-11, PO-07, PO-18, APR-04, APR-06, RCV-12, RCV-11 (rollback) |
| BR-15 | VP-05, VP-10, VP-11 |
| BR-16 | RCV-07, RCV-08, RCV-10, REG-04 |
| BR-17 | RCV-11, SYS-02, REG-05, REG-06 |
| BR-18 | PO-07, PO-15 |

### Code0 regression areas (CR-27)

| Area named in the review | Tests |
|---|---|
| Last-admin concurrent updates | USR-05 |
| Pending vs deactivated accounts | AUTH-08, AUTH-10, USR-03 |
| Ordering from invalid states; successful order + audit | PO-18 |
| Vendor/product archive concurrency | VP-13, PO-10 |
| Protected demo accounts | USR-06 |
| Product restoration | VP-11 |
| Expected delivery date | PO-17 |
| Receipt retry and conflict | RCV-07, RCV-08, RCV-10 |
| Transaction rollback | RCV-11 |
| Activity-log filters | ACT-01 |
| User pagination | USR-02 |
| Dashboard monetary consistency | DSH-02 |
| Authentication on every endpoint; role check before validation | REG-01, REG-02 |
| User emails visible only to admins; SPA CSP | SEC-01, SEC-02 |

### Decisions

D-01 PO-07 · D-02 PO-01, PO-02 · D-03 APR-01–03 · D-04 AUTH-01–04, USR-01 · D-05 AUTH-06, AUTH-09,
AUTH-13 · D-06 USR-06 · D-07 RCV-07, RCV-08, RCV-10 · D-08 RCV-11, SYS-02 · D-09 PO-07, PO-16 ·
D-10 VP-07, VP-09 · D-11 VP-11 · D-12 PO-13, PO-16 · D-13 PO-10, PO-11, VP-13, RCV-13 ·
D-14 PO-13, PO-15 · D-15 status asserted throughout · D-16 DSH-02 · D-17 CI install from lockfile ·
D-20 ACT-01, ACT-02 · D-22 PO-03, PO-08, PO-09, VP-04 · D-23 PO-17. D-18, D-19 and D-21 are
repository and infrastructure settings, checked in the Phase 1 review rather than by tests.

Phase 10 check: every ID in §2 appears in a test name, and no test is skipped (`it.skip`, `.todo`,
`.only` searched).

## 4. Commands and evidence

Commands are defined in Prompt 1. Results are recorded only from actual runs: the command, the
date, and pass/fail counts copied from the output.

| Date | Command | Result | Notes |
|---|---|---|---|
| 2026-12-18 | `npm test` (Vitest 5.1.2, MongoDB 8.3.16 replica set) | 4 files, 18 tests passed, 0 failed | SYS-01 (5 tests), SYS-02 (3), SYS-03 (8), plus 2 `runInTransaction` harness checks that are not among the 79 IDs |
| 2026-12-18 | `npm test` after adding `GET /ready` | 4 files, 20 tests passed, 0 failed | SYS-01 now 7 tests: ready 200 when connected; with the DB disconnected, ready 503 `SERVICE_UNAVAILABLE` and health 200 `degraded` |
| 2026-12-18 | `npm test` (Phase 2) | 6 files, 28 tests passed, 0 failed | Adds 6 model checks (normalization, enums, uniqueness, immutable `vendorId`, safe-integer money, PO lines and `version`, declared indexes) and 2 seed checks (refusal without passwords; idempotent re-run that keeps received stock). None are among the 79 IDs |
| 2026-12-18 | `node scripts/seed.js` x3 against a temporary `MongoMemoryReplSet` | no passwords: exit 1, named refusal; run 1 and run 2: exit 0, `{ users: 4, vendors: 5, products: 11 }` | No password text in any output |
| 2026-12-18 | `npm test` (Phase 2 corrections) | 6 files, 43 tests passed, 0 failed | Model checks now 11 (adds required fields, invalid enums, quantity limits, `vendorId` immutability through update queries, receipt schema, Counter uniqueness and 25 concurrent increments giving 1–25). Seed checks now 12 (6 refusals that write nothing, 2 conflict refusals, credential redaction, dataset shape, rerun preserving stock and account state, partial-seed fill-in). None are among the 79 IDs. Receipt idempotency is not tested here (Phase 6). Mutation check: setting `immutable: false` on `Product.vendorId` makes the immutability test fail |
| 2026-12-18 | `npm run seed -- [--confirm]` x6 against a temporary `MongoMemoryReplSet` | production: exit 1; no `--confirm`: exit 1; DB-name mismatch: exit 1; unreachable host with credentials in the URI: exit 1, credentials not printed; run 1: created 4/8/24; run 2: created 0/0/0, present 4/8/24 | No password or connection string in any output |
| 2026-12-18 | Atlas `vendorflow_dev` (run by Claude Code): `hello`, transaction probe, `npm run seed -- --confirm` x2, record check, server `/health` and `/ready` | replica set: yes; rollback probe left nothing; DB empty before seeding; run 1 created 4/8/24, run 2 created 0/0/0; 7 active + 1 archived vendor; 24/24 products link to a vendor; 3 under the archived vendor; 1 archived product; 7 low-stock; tax rates 0/5/12/18/28%; unique indexes on email, vendorCode, sku, poNumber; no `passwordHash` in default queries; `/health` and `/ready` 200 with `db: up` | Credentials stayed in the git-ignored `server/.env` |
| 2026-12-18 | `npm test` (Phase 3) | 8 files, 64 tests passed, 0 failed | Adds AUTH-01–13 and USR-01–06 (plus `/auth/me`+logout and malformed/unknown id checks). Mutation check: removing the `user-admin-guard` write makes USR-05 fail |
| 2026-12-18 | Manual role check against Atlas `vendorflow_dev` (run by Claude Code) | admin, officer, officer2, approver each log in (200) with the expected role; `GET /users` 200 for admin, 403 for the others; wrong password 401 `INVALID_CREDENTIALS`; no token 401 | Server log contained no password or bearer token |
| 2026-12-18 | `npm test` (Phase 4) | 9 files, 78 tests passed, 0 failed | Adds VP-01–13 and a vendor-update check. VP-10's new-PO assertion completes in Phase 5 (PO-11). Mutation check: replacing the vendor lock's conditional write with a plain read makes VP-13 fail (`['archive','commit']`) |
| 2026-12-18 | Read-only API check against Atlas `vendorflow_dev` (Claude Code) | 8 vendors (VEN-008 archived), 24 products, 20 orderable, 7 low-stock (all on active vendors and products), approver archive 403 | No writes made |
| 2026-12-18 | `npm test` (Phase 5) | 11 files, 98 tests passed, 0 failed | Adds PO-01–05 (unit: money, rounding, overflow, full transition table) and PO-06–17 (Phase 5 parts), plus a received-value pro-rating unit check and the IST calendar boundary. PO-10's order step, PO-17's receive step and PO-18 complete in Phase 6 |
| 2026-12-18 | Draft created on Atlas `vendorflow_dev` through the API (Claude Code) | `PO-2026-000001`: 10 x 32,000 paise at 1200 bps stored as subtotal 320,000, tax 38,400, total 358,400 (matches hand calculation); `PO_CREATED` audit present; then cancelled | |
| 2026-12-18 | `npm test` (Phase 6) | 12 files, 119 tests passed, 0 failed (new file stable over 3 consecutive runs) | Adds APR-01–06, RCV-01–13, PO-18, PO-10's order step, PO-17's receive step and a stock-overflow rollback check. Mutation check: dropping the session from the stock `$inc` makes RCV-11 fail |
| 2026-12-18 | Approval-to-receipt run on Atlas `vendorflow_dev` through the API (Claude Code) | `PO-2026-000002`: create 201, submit 200, self-approve 403 `SELF_APPROVAL`, approver approve 200, approver order 403, officer order 200, receive 4 → PARTIALLY_RECEIVED, same key replay 200 `replayed: true`, receive 7 → 422 `OVER_RECEIPT`, receive 6 → RECEIVED; stock 1 → 11 (+10, replay not double-counted) | No credentials printed |
| 2026-12-18 | `npm test` (Phase 7, both workspaces) | server 12 files, 119 tests; client 1 file, 16 tests; 0 failed | Adds CLI-01 (rupee input to paise and back, Indian and Western grouping, no float arithmetic). The first run caught a parser bug: `12,34` was accepted as 1234 rupees |
| 2026-12-18 | Headless Chrome (puppeteer-core, Claude Code) against the local API and Atlas `vendorflow_dev` | unauthenticated `/` redirects to `/login`; register link hidden (registration off); empty submit shows both field errors; keyboard focus order email → password → Sign in, Enter submits; wrong password shows the generic message; officer login lands on the dashboard; unknown route shows 404 page; at 390 px the sidebar is hidden, no horizontal overflow, the menu sheet opens and Escape closes it; invalid stored token returns to `/login` with "Your session ended" (5/5 runs) and clears the token; `/register` shows "Registration is closed"; sign out through the keyboard menu clears the token; no console errors after adding the favicon | Desktop (1280 px) and mobile (390 px) screenshots reviewed by Claude Code, not committed. Server log had no password or bearer token. A manual check by the developer in a real browser is still outstanding |
| 2026-12-18 | `npm test` (Phase 8, both workspaces) | server 12 files, 119 tests; client 1 file, 18 tests; 0 failed | Adds the PO-07 client estimate check (UI estimate equals the server rounding rule) and a null-on-overflow check |
| 2026-12-18 | Headless Chrome end-to-end run (puppeteer-core, Claude Code) against the local API and Atlas `vendorflow_dev` | officer: empty vendor form shows 9 errors; vendor and product (₹1,250.50, 18%, stock 5) created; PO estimate ₹14,755.90 equals the stored total (also by hand); submit; creator sees no approve button and the self-approval note. Approver: PO in the queue, no New PO button, `/purchase-orders/new` → 403 page, empty reject reason blocked, approve, no order button. Officer: order; receiving 11 of 10 blocked in the form; receive 4 → Partially received (6 remaining); receive 6 → Received; inventory shows 15. Admin: demo accounts and own account locked. Officer at `/settings/users` → 403 page. At 390 px the widest element ends at 390 px. No console errors | Final run `PO-2026-000006` (synthetic data, `UI-` prefixed vendors). Desktop and mobile screenshots reviewed by Claude Code, not committed. The developer's own browser check is still outstanding |
| 2026-12-18 | `npm test` (Phase 9, both workspaces) | server 13 files, 125 tests; client 2 files, 20 tests; 0 failed (new server file stable over 3 runs) | Adds ACT-01, ACT-02, DSH-01–04 and activity-label unit tests. Mutation checks: bucketing trends by UTC month makes DSH-03 fail; counting PENDING_APPROVAL as committed makes DSH-02 fail |
| 2026-12-18 | Dashboard compared with Atlas `vendorflow_dev` (read-only script, Claude Code) | active vendors 13, orderable products 24, low stock 6, pending approvals 0, committed 23,366,360 paise, received 23,366,360 paise, the status counts, the 6 trend months and the 5 recent POs all equal an independent recomputation from the collections (trends grouped by MongoDB `$dateToString` in Asia/Kolkata) | Committed equals received because every committed PO in the dev DB is fully received |
| 2026-12-18 | Headless Chrome dashboard and activity check (Claude Code) | KPIs present with no "spend"/"paid" wording; both charts render with labelled `role="img"`; hover tooltip; table view lists all 8 statuses; the activity filter "Purchase order received" shows only those rows, with actors by name and role; at 390 px the widest element ends at 390 px; a 500 from the dashboard API shows the error state and Retry recovers; an empty response shows zeros and the three empty states; no console errors | The empty and failure states were produced by intercepting the dashboard responses in the browser; the empty-database API response itself is covered by DSH-04. Screenshots reviewed by Claude Code, not committed |
| 2026-12-18 | `npm test` (Phase 10, both workspaces), then the server suite twice more | server 14 files, 132 tests; client 3 files, 25 tests; 0 failed; the server suite passed 3 runs in a row | Adds REG-01–07, CLI-02, CLI-03. REG-03 and REG-05 failed on their first run because of test mistakes (reading `version` from the raw document, comparing the counter's `updatedAt`), fixed in the tests. Mutation checks: removing `authenticate` from the activity-log router fails REG-01; validating before the role check on `POST /products` fails REG-02 |
| 2026-12-18 | Headless Chrome, two QA items (Claude Code) on Atlas `vendorflow_dev` | two tabs edit one draft: the second save shows "Someone else changed this draft" with Save disabled, stored notes are the first tab's; triple-clicking "Record receipt" for 2 units: one receipt, stock 15 → 17; no console errors | Synthetic POs PO-2026-000008 (draft) and PO-2026-000009 (partially received) remain in the dev DB |
| 2026-12-18 | `npm audit` and `npm audit --omit=dev` (Phase 11) | 0 vulnerabilities in both | |
| 2026-12-18 | `npm test` (Phase 11, both workspaces) | server 14 files, 133 tests; client 4 files, 27 tests; 0 failed | Adds SEC-01 (it failed before the F-02 fix, as expected) and SEC-02. Mutation check: adding `'unsafe-inline'` to `connect-src` fails SEC-02 |
| 2026-12-18 | Production build served locally with the exact `client/vercel.json` headers and rewrite (API origin swapped for `http://localhost:4000`, `upgrade-insecure-requests` dropped for plain-http localhost), headless Chrome (Claude Code) | login, dashboard charts, PO list and detail, vendor dialog, selects and the activity page: 0 CSP violations, 0 console errors; reloading a deep link renders the page; self-hosted Inter loads; an injected inline script and a script from another host are both blocked | The real Vercel deployment still needs the same check (Phase 12) |
| 2026-12-18 | `npm test` (Phase 12, both workspaces) | server 14 files, 134 tests; client 4 files, 27 tests; 0 failed | Adds SYS-04 |
| 2026-12-18 | Render build simulated in a clean clone: `npm ci --workspace server --omit=dev` (Claude Code) | 129 packages, no client or dev packages; `server/src/app.js` loads; `server.js` without env exits with `CONFIG_ERROR` naming the missing variables; bcrypt hashes and verifies from its prebuilt binary | Real Render and Vercel deployments not performed (need the developer's accounts) |
| 2026-12-18 | `npm test` (Phase 13, both workspaces) | server 15 files, 135 tests; client 4 files, 27 tests; 0 failed | Adds a unit check that `server/src/docs/openapi.yaml` documents exactly the 36 endpoints, each with an `operationId` (not a test-plan case; a documentation guard) |
| 2026-12-18 | README followed from a fresh clone of the branch (Claude Code) | `npm install` (482 packages), env examples copied, `npm test` 135 + 27 passed, `npm run build` and `npm run lint` pass; no `.env`, CLAUDE.md or PDF is tracked; secret scan of tracked files found nothing | Seeding and `npm run dev` need database credentials and were not repeated in the clone (both were exercised in earlier phases) |
| 2026-12-18 | Client build guard (Claude Code) | empty `VITE_API_URL` and one with a path both fail the build with a clear message; the local `.env` origin builds | |

## 5. Manual QA checklist (browser)

The boxes are for the developer's own run in a real browser. *Automated:* notes say what Claude
Code's headless Chrome runs (Phases 7–10, §4) already exercised; they do not tick the box.

- [ ] Login as each seeded role; wrong password shows a generic error; logout returns to `/login`
- [ ] Register link hidden when registration is disabled
- [ ] Each role sees only its permitted nav items and actions; a forbidden URL shows `/403`
- [ ] Admin adds a user, activates a pending user; changing a seeded demo account shows "protected"
- [ ] Vendor create/edit/archive/restore; product create with initial stock; the edit form has no stock or vendor field
- [ ] Archived vendor's products are shown as "not orderable" in inventory and are missing from the PO product picker
- [ ] Product restore is refused while its vendor is archived
- [ ] PO: create with 2 lines and a delivery date, edit draft, submit; the preview total equals the backend total
- [ ] Two tabs edit the same draft: the second save shows a "changed elsewhere" error. *Automated: Phase 10*
- [ ] Below-threshold PO approved by officer2; above-threshold PO blocked for officers, approved by approver
- [ ] Self-approval attempt shows an error; reject with a reason, and the reason is visible
- [ ] Order, partial receive, full receive; `/inventory` stock values match. *Automated: Phase 8*
- [ ] Double-click the receive submit button: stock increments once. *Automated: Phase 10*
- [ ] Dashboard: "committed procurement value" and "received goods value" labels (no "spend" or "paid"); figures match the DB; empty and API-down states render. *Automated: Phase 9*
- [ ] Mobile width (375 px): sidebar collapses, tables scroll
- [ ] Keyboard only: dialogs trap focus, Esc closes, every form is reachable
- [ ] Browser console has no errors
- [ ] Deployed: the first request after idling shows a loading state during the cold start
