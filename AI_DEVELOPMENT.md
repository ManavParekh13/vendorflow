# VendorFlow — AI Development Record

The developer owns the architecture, decisions, independent verification and final submission.
Claude Code is the main implementation assistant. **Code0 is mandatory for the assessment** and
cannot be replaced by Claude Code output.

## Rules

1. Record only activity that actually happened. Never invent prompts, findings, outputs or screenshots.
2. Each entry states the independent verification: what was checked, by whom, and how.
3. Rejected or deferred AI suggestions are recorded too, with the reason.
4. Evidence (screenshots, exported transcripts, test output) goes in `docs/evidence/code0/` and is
   linked from here. Until it is added, an entry says where the evidence is held.
5. If no real bug comes up, record four genuine Code0 activities. Do not stage a bug.

## Claude Code log

Claude Code was the main implementation assistant. The developer wrote the requirements, made the
23 design decisions (D-01 to D-23 in SPECIFICATION.md §11) and approved the phase plan. Claude Code
wrote most of the code and tests.

| Stage | Date | What Claude Code did | Developer's role | Verification |
|---|---|---|---|---|
| Planning (Phase 0) | 2026-12-18 | Turned the brief into the six planning files; listed risks and open decisions; applied Code0 activity 1 as CR-01–CR-28 | Decided or modified every decision in two review rounds; ran Code0 activity 1 | Each Code0 finding checked against the planning files before it was applied |
| Foundation, models, seed (Phases 1–2) | 2026-12-18 | Workspaces, Express skeleton, health and readiness endpoints, CI, six models, insert-only seed with safeguards | Reviewed each phase; asked for the readiness endpoint, stricter seed safeguards and more seed data | Lint, tests and build on each phase; the first test run caught a real bug (`PORT=0` rejected) |
| Features, UI, tests, security, docs (Phases 3–14) | 2026-12-18 | Auth and RBAC, vendors and products, PO engine, approvals and receiving, React UI, dashboard, regression tests, security audit, CI/deployment config, README and OpenAPI. Run as one autonomous session that the developer authorized, merged through PRs #3–#14 | Authorized the run and its Git workflow (PR per phase, merge only on green CI) | Tests, mutation checks (deliberate bugs in money, months, status and rollback were caught), headless browser runs, a security audit and a full-history secret scan |
| Submission follow-ups | 2026-12-21 | Screenshots from a local run; fixed the empty Vendor column it found there; verified and fixed the Code0 findings from activities 2–4 with failing-first tests | Ran Code0 activities 2–4 and approved each fix | Full suite (server 138, client 27), lint, format and build before every merge; CI on PRs #15–#18 |

## Code0 activities

Status: activities 1–5 done by the developer in Code0 (VS Code). Evidence is screenshots in
`docs/evidence/code0/`.

| # | Activity | When | Actual prompt | Findings | Accepted / rejected | Independent verification | Outcome | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1 | Architecture analysis of the planning documents (read-only) | 2026-12-18, before any code | Review the six planning files; analyze architecture, database relationships, authentication, the PO state machine, transaction boundaries and the implementation plan; identify (1) architectural inconsistencies, (2) missing requirements, (3) security risks, (4) database integrity risks, (5) unnecessary complexity, (6) maintainability recommendations; cite files and sections; do not modify files (full text in screenshot 1) | Seven architectural inconsistencies (A1–A7, e.g. A2: pending and deactivated users could not be told apart; A3: D-13 vs BR-03 on ordering from an archived vendor). Missing requirements (no exit from ORDERED, no password policy, `DEMO_MODE` could not identify seeded accounts, undefined effects of archiving a vendor). Security risks (high: last-admin guard beaten by write skew; medium: JWT in `localStorage` needs a CSP on Vercel, `trust proxy` must be a hop count, login timing and enumeration; low: pin HS256, ObjectId comparison with `!=`). Integrity risks (vendor/product checks skipped by write skew, shared test DB, transaction session discipline, undefined counter year). Complexity (`payloadHash`, two registration flags). Recommendations (CI early, more time for Phase 6, register `/products/low-stock` before `/:id`) | All findings accepted and applied to the planning files as CR-01–CR-28 (SPECIFICATION.md §12). Three corrected errors in the earlier plan (CR-17, CR-22, CR-25). "Scope limitations" accepted as documented limitations, not features (CR-28) | The developer ran the review. Claude Code checked each finding against the then-current planning files before applying it. On 2026-12-21 Claude Code confirmed several in the code: the last-admin guard serializes on a `user-admin-guard` counter; login runs bcrypt on a dummy hash for unknown emails; `trust proxy` comes from `TRUST_PROXY`; JWT is pinned to HS256; users have a separate `status` (A2); seeded users carry `isDemoAccount`; vendor and product eligibility uses the write lock | Plan corrected before implementation; the security and integrity items are implemented and covered by tests | Screenshots: [1](docs/evidence/code0/01-planning-review-1.png), [2](docs/evidence/code0/01-planning-review-2.png), [3](docs/evidence/code0/01-planning-review-3.png), [4](docs/evidence/code0/01-planning-review-4.png), [5](docs/evidence/code0/01-planning-review-5.png), [6](docs/evidence/code0/01-planning-review-6.png) |
| 2 | Transaction and purchase-order concurrency review (read-only) | 2026-12-21, on `main` after PR #15 | Prompt for activity 2 ([below](#code0-prompts-used-for-activities-2-4)) (session check, retry-safe callbacks, conditional transitions, draft version, over-receipt, idempotency, stock overflow, integer paise) | Two defects. (1) The `objectId` validator accepted uppercase hex, but services compare ids as lowercase strings: an uppercase `productId` gave a 500 on create/edit (`buildLines` lookup miss), a wrong 422 on receive, and got past the duplicate-product check. (2) `createPurchaseOrder` called `istYear()` twice (before and inside the transaction): a create spanning IST midnight could upsert a counter that was never ensured, and a duplicate-key race there is not retried (500). All other checks reported as holding | Both accepted. (1) Fixed at the shared validator: ids are normalized to lowercase after validation, so every route benefits. (2) The year is computed once and passed to `nextPoNumber` | Claude Code re-read the cited lines and confirmed both. For (1) it wrote CODE0-01 and CODE0-02 in `server/tests/integration/regression-gaps.test.js` first: both failed with 500 before the fix and pass after it. (2) has no automated test (it needs the clock to cross midnight between two calls); verified by reading the diff | Two defects fixed; full suite green | Screenshots: [1](docs/evidence/code0/02-po-concurrency-review-1.png), [2](docs/evidence/code0/02-po-concurrency-review-2.png), [3](docs/evidence/code0/02-po-concurrency-review-3.png) |
| 3 | End-to-end purchase-order trace (read-only) | 2026-12-21, after activity 2 | Prompt for activity 3 ([below](#code0-prompts-used-for-activities-2-4)): create -> submit -> approve -> order -> receive (partial) -> receive (rest), naming route, middleware, validator, controller, service, documents written and response shape, and comparing with SPECIFICATION.md and BUSINESS_RULES.md | No step differs from the spec: roles match §5, BR-03/04/08/09/11/16/17 are enforced where specified, eligibility is re-checked at create, submit and order (D-13), status codes match §8. Three notes: (1) the uppercase-id bug from activity 2, which Code0 called "still unfixed"; (2) the eligibility lock also writes the Vendor document (`__v` + 1), which was missing from the prompt's document list; (3) create and status-change responses return plain ids while `GET /:id` expands vendor and users | (1) Already fixed on this branch, so no further change. (2) Accepted as intended: it is the eligibility lock from CR-14, and nothing reads that version. (3) Accepted, not changed: the spec does not fix either shape, and the client reloads the PO after each action | Claude Code confirmed (1) with CODE0-01 (passes on this branch), (2) in `server/src/services/eligibility.service.js` (`$inc: { __v: 1 }` on vendor and products), and (3) from CODE0-01's create response (`productId` is a plain id string) | Trace matches the spec; no new defects | Screenshots: [1](docs/evidence/code0/03-po-trace-1.png), [2](docs/evidence/code0/03-po-trace-2.png), [3](docs/evidence/code0/03-po-trace-3.png), [4](docs/evidence/code0/03-po-trace-4.png), [5](docs/evidence/code0/03-po-trace-5.png), [6](docs/evidence/code0/03-po-trace-6.png) |
| 4 | Test-gap analysis and code-quality review (read-only; Code0 used a helper agent for the code review and re-checked its findings) | 2026-12-21, on `main` after PR #16 | Prompt for activity 4 ([below](#code0-prompts-used-for-activities-2-4)): planned test IDs without a test, assertions weaker than TESTING_PLAN.md, untested business rules; duplication, dead code, inconsistent error codes, HTTP concerns in services; ranked by impact | No planned test ID is missing (SEC-02 lives in `client/vercel.json`'s test). **High:** H1 the PO-17 receive test was hollow: it wrote a `Date` into a `YYYY-MM-DD` string field via `updateOne` and asserted only the machine clock. H2 the `to` values of the transition table were unused: callers passed the target status as literals. **Medium:** M1 an oversized body returned 413 with `VALIDATION_ERROR` (§8 allows that code only with 400). M2 "₹50,000" was typed by hand in the limit message. M3 the BR-14 product-archive audit was never asserted. M4 the stock-overflow test did not prove rollback of stock, receipts and audit. M5–M7 duplication: the status-change-plus-audit code exists twice, pagination is written twice instead of using `paginate()`, `ensureCounter` is copied in two services. **Low:** partial checks (BR-01 on edit through the API, RCV-08, USR-05 error codes, PO-16 terminal states, BR-15 no DELETE routes), the unreachable role check in `assertCanDecide`, `AppError(401)` built directly in `auth.service.js`, archive/restore written two ways, two `notFound` functions, naming (`poPolicy.js`, `activeVendorIds` location). No service touches `req`/`res` | **Fixed:** H1, H2, M1, M2, M3, M4. **Accepted, not changed:** M5–M7 and the low items. They are maintainability or partial-coverage notes with no behaviour defect, and a refactor this late adds risk for no user-visible gain; they are listed as future improvements | Claude Code re-read every cited line before acting. H1: the test now stores `'2020-01-01'` in the field's own format and asserts the PO is RECEIVED and stock rose. H2: `transition()` takes the target from `TRANSITIONS[action].to`; callers no longer pass it, and audit metadata uses the written status. M1: new CODE0-03 failed with 413 on the old handler and passes with 400. M2: the message is derived from `APPROVAL_THRESHOLD_PAISE`, and the limit test now asserts "₹50,000". M3: VP-10 asserts one `PRODUCT_ARCHIVED` entry. M4: the overflow test asserts stock, receipts, status and audit are unchanged | Six findings fixed; full suite green (server 138, client 27) | Screenshots: [1](docs/evidence/code0/04-test-gaps-1.png), [2](docs/evidence/code0/04-test-gaps-2.png), [3](docs/evidence/code0/04-test-gaps-3.png), [4](docs/evidence/code0/04-test-gaps-4.png), [5](docs/evidence/code0/04-test-gaps-5.png) |
| 5 | Refactor implemented by Code0 (code-writing) | 2026-12-21, on branch `refactor/code0-dedup` after PR #19 | "Refactor VendorFlow to remove the duplication you found in your last review, without changing behaviour: (1) make the purchase-order list and `findPage` in product.service.js use the shared `paginate()`, adding select/map options if needed; (2) move `ensureCounter` into one shared helper used in both places. Keep every existing test passing. Show me the diff before applying it." Then: "Yes, apply it, then run npm run lint and npm test." | Code0 found `ensureCounter` was also inlined (not named) in `user.service.js`; `paginate()` needed only a `select` option, since services already post-process items | Code0's proposed diff accepted as shown, plus one comment removal it reported | Claude Code reviewed the applied diff against the proposal, confirmed every `findPage` caller passes a sort (so `paginate`'s default sort never applies), and re-ran `npx prettier --check .`, `npm run lint`, `npm run build` and `npm test` (server 138, client 27). Code0 had run lint and tests itself | Duplication findings M6 (pagination) and M7 (`ensureCounter`) from activity 4 removed; behaviour unchanged. M5 (two status-change paths) remains | Screenshots: [1](docs/evidence/code0/05-dedup-refactor-1.png)–[7](docs/evidence/code0/05-dedup-refactor-7.png) (proposal), [8](docs/evidence/code0/05-dedup-refactor-8.jpg) (applied, checks run); [transcript of the apply step](docs/evidence/code0/05-dedup-refactor-apply.md) |

### Code0 prompts used for activities 2-4

Pasted into Code0 as written below.

**Activity 2: transaction and purchase-order logic review**

```text
Review VendorFlow's purchase-order workflow for correctness under concurrency.
Read server/src/utils/transaction.js, server/src/services/poPolicy.js,
server/src/services/purchaseOrder.service.js, server/src/services/poWorkflow.service.js,
server/src/services/eligibility.service.js and BUSINESS_RULES.md sections 2-5.
Check: every write and audit log in a transaction receives the session; transaction callbacks
have no side effects outside MongoDB; status changes are conditional on the expected status;
draft edits check the version; receiving cannot over-receive or double-count stock under
concurrent or retried requests; idempotency-key replay and reuse; stock overflow; money
calculations stay integer paise. Give a failure scenario for every finding.
```

**Activity 3: end-to-end function tracing**

```text
Trace one purchase order through VendorFlow from the HTTP request to MongoDB and back:
create -> submit -> approve -> order -> receive (partial) -> receive (rest).
For each step name the route, middleware, validator, controller, service function, the MongoDB
documents written (PurchaseOrder, Product, ActivityLog, Counter) and the response shape.
Point out any step where the code differs from SPECIFICATION.md or BUSINESS_RULES.md.
```

**Activity 4: testing gaps and code quality**

```text
Compare server/tests/ with TESTING_PLAN.md. Report planned test IDs that have no test, tests
whose assertions are weaker than the plan states, and business rules in BUSINESS_RULES.md that no
test exercises. Then review the server code for duplication, dead code, inconsistent error codes
or naming, and functions that mix HTTP concerns into services. Rank findings by impact.
```
