# Interview guide

Notes for explaining VendorFlow in an interview. Each answer points to the file that proves it, so
you can open it on screen. Practise saying these in your own words; the reviewers are checking that
you understand the code, not that you can recite this page.

## 1. The 60-second overview

VendorFlow is a procurement system for a small purchasing team. Officers maintain vendors and
products and raise purchase orders; the server computes every total; an approval step separates
duties; ordered goods are received in one or more deliveries and stock follows exactly what
arrived; a dashboard and an audit log show what is committed and who did what.

Technically it is a modular monolith: a React SPA, an Express 5 API, and MongoDB as a replica set
so that every change and its audit entry commit in one multi-document transaction.

## 2. Architecture

- **Request path:** route → `authenticate` (reloads the user) → `authorize(roles)` → `validate`
  (strict Zod) → controller → service → model.
  `server/src/routes/purchaseOrder.routes.js`, `server/src/middleware/*`.
- **Why business rules only in services:** one place to test and one place to change; controllers
  stay thin, so the same rule cannot drift between endpoints.
- **Why a monolith:** one team, one deployable, transactions across collections. Microservices
  were explicitly out of scope.
- **Why MongoDB must be a replica set:** multi-document transactions need one. `server.js` checks
  `hello` at startup and exits with `CONFIG_ERROR` otherwise (`server/src/config/db.js`).

Likely question: _"Why not put the checks in the controllers?"_ Because then each controller
re-implements them; services are called from tests directly and from every route.

## 3. The purchase order state machine

`server/src/services/poPolicy.js` holds one table, `TRANSITIONS`:

| From                         | Action  | To                             |
| ---------------------------- | ------- | ------------------------------ |
| DRAFT                        | edit    | DRAFT                          |
| DRAFT                        | submit  | PENDING_APPROVAL               |
| DRAFT                        | cancel  | CANCELLED                      |
| PENDING_APPROVAL             | approve | APPROVED                       |
| PENDING_APPROVAL             | reject  | REJECTED (reason required)     |
| APPROVED                     | order   | ORDERED                        |
| ORDERED / PARTIALLY_RECEIVED | receive | PARTIALLY_RECEIVED or RECEIVED |

- Anything else is 409 `INVALID_TRANSITION`; tests PO-04 and PO-05 walk every (status, action) pair.
- After a receipt the status is **derived** from cumulative quantities, never chosen by the client.
- Approval policy (`poWorkflow.service.js`, `assertCanDecide`): never the creator
  (`SELF_APPROVAL`); an officer only below 5,000,000 paise (₹50,000, tax-inclusive)
  (`APPROVAL_LIMIT_EXCEEDED`); approver or admin for any amount. Tests APR-01 to APR-03 check the
  boundary at 4,999,999 and 5,000,000.

## 4. Authentication and authorization

- Login: bcrypt compare; an unknown email still runs bcrypt against a dummy hash, so timing and
  the 401 message are identical (`auth.service.js`, AUTH-07). Account status (pending,
  deactivated) is revealed only after the password is correct (AUTH-08).
- JWT: HS256 pinned on verify (rejects `alg: none` and HS512, AUTH-09), payload `{ sub }` only,
  2-hour expiry, secret at least 32 characters, checked at startup (`config/env.js`).
- Every request reloads the user, so deactivating someone or changing their role applies at once
  (AUTH-10).
- Roles are checked before validation (REG-02); per-record rules (creator, threshold) live in the
  services. The UI hides buttons only as a convenience (`client/src/lib/permissions.js`).
- Admin safety: an admin cannot change their own role or status; concurrent admin changes
  serialize on a guard document, so the last active admin cannot be removed (USR-05).
- Known trade-off: the token is in localStorage (XSS-readable) and logout does not revoke it.
  Mitigations: the CSP with `script-src 'self'`, React escaping, no third-party scripts, 2-hour expiry.

## 5. Money

- All amounts are **integer paise**; tax rates are **basis points** (1800 = 18%). No floats.
- Per line, in BigInt (`server/src/utils/money.js`):
  `subtotal = qty × price`, `tax = (subtotal × bps + 5000) div 10000` (half-up), `total = subtotal + tax`.
  The PO totals are the sums of the line values. Every result is checked with
  `Number.isSafeInteger`; otherwise 422 `AMOUNT_OUT_OF_RANGE`.
- Worked example (from test DSH-02): 3 units at 1,000 paise and 12.34% (1234 bps).
  Subtotal 3,000; tax = (3,000 × 1,234 + 5,000) div 10,000 = 3,707,000 div 10,000 = 370; total 3,370.
- Received goods value pro-rates each line half-up: 2 of 3 received →
  (2 × 3,370 × 2 + 3) div (2 × 3) = 13,483 div 6 = 2,247 (the exact value is 2,246.67). A fully
  received line contributes exactly its line total.
- The client shows an **estimate** with the same rule (`client/src/lib/money.js`); the stored
  server total is authoritative.

Likely question: _"Why BigInt if the totals fit in a Number?"_ Intermediate products do not:
100 lines × 1,000,000 units × ₹1 crore exceeds 2⁵³, so the multiplication is done in BigInt and
only the checked result becomes a Number.

## 6. Transactions, concurrency and idempotency

- `runInTransaction(fn)` (`server/src/utils/transaction.js`) wraps `session.withTransaction`,
  which retries transient errors. Every read and write inside passes `session` explicitly. The
  audit insert is inside the same transaction, so either both commit or neither does (RCV-11,
  REG-05, REG-06 force the audit insert to fail and check that nothing changed).
- **Conditional writes:** a transition updates with the filter `{ _id, status: <expected> }`. Two
  approvals at the same moment write the same document; one gets a write conflict, retries, sees
  APPROVED and returns 409 (APR-06).
- **Draft edits** filter on `version` too, so two tabs cannot overwrite each other silently: one
  gets 409 `STALE_VERSION` (PO-14, REG-03), and the UI shows "Someone else changed this draft".
- **Eligibility lock:** creating, editing, submitting and ordering _write_ to the vendor and
  product documents inside the transaction. A concurrent archive then conflicts and serializes. A
  plain read would see a snapshot and miss it (VP-13).
- **Idempotent receiving:** the client generates a UUID when the dialog opens. The server updates
  the PO only if that key is not already recorded on it; a repeat with the same lines replays the
  stored receipt, and different lines give 409 `IDEMPOTENCY_KEY_REUSED`. Concurrent identical
  requests add stock once (RCV-10). Keys are scoped per PO (REG-04).
- Stock increments carry an overflow guard in the filter, so an increment can never exceed a safe
  integer.

## 7. Testing approach

- Integration tests run against `MongoMemoryReplSet`, a real replica set in memory, so
  transactions and write conflicts are real. Collections are cleared with `deleteMany` (never
  dropped) so unique indexes stay in force.
- Each test ID traces to a business rule or decision (TESTING_PLAN.md §3).
- Mutation checks were used to prove that the important tests can fail: for example, removing the
  session from the stock increment made RCV-11 fail; bucketing trends by UTC instead of IST made
  DSH-03 fail.

## 8. How AI was used and verified

Claude Code wrote most of the code under your direction, phase by phase. What you should be able
to say, with examples you have checked yourself:

- Every phase went through a PR with CI; nothing was merged on a red build.
- Claims were verified by running things, not by reading the AI's summary: the test suite, the
  API against the dev database, and headless browser runs.
- Examples where verification changed the result (recorded in AI_DEVELOPMENT.md and
  TESTING_PLAN.md §4): the rupee parser accepting `12,34` (CLI-01 caught it); a mobile layout
  overflow found in screenshots; user emails leaking to non-admins through the activity log
  (audit F-02); client text limits larger than the API's; two wrong statements in the README draft.
- **Code0:** _[your own Code0 sessions go here: what you asked, what it found, what you decided, how
  you checked it. Do not describe Claude Code's work as Code0's.]_

## 9. Questions to rehearse

1. Walk through what happens, file by file, when an approver clicks Approve.
2. Two officers receive the last 5 units at the same time. What happens and why?
3. How would you add "cancel after ordering"? (New transition, stock and audit rules, tests.)
4. Why is the dashboard value called "committed procurement value" and not "spend"?
5. How would you scale the dashboard if there were a million POs? (Stored rollups.)
6. What would you change to remove the localStorage token risk? (httpOnly cookie, refresh tokens,
   CSRF protection.)
7. Show a test that would fail if transactions were removed.
