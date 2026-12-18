# VendorFlow — Implementation Plan

One prompt = one phase. A phase is done only when its acceptance criteria are met **and** the
developer approves it. "Verified" means a command was run and its output observed.

**Time budget:** internal target 12–20 h (the assessment allows 72 h; the exact deadline is not
yet confirmed). The allocation below adds time for models/seed and for approval, ordering,
receiving and concurrency, compared with the spec's 17.5 h, and takes it from UI polish and docs.

| Phase | Hours | Phase | Hours |
|---|---|---|---|
| 0 Planning | 1 (done) | 8 Functional frontend | 2 |
| 1 Foundation + basic CI + smoke-test prep | 1.5 | 9 Dashboard and audit | 1 |
| 2 Models and seed | 1.5 | 10 Test completion | 1 |
| 3 Auth and users | 1.5 | 11 Hardening | 1 |
| 4 Vendors and products | 1.5 | 12 CI and deployment | 0.75 |
| 5 PO creation | 1.5 | 13 Documentation | 0.75 |
| 6 Approval, ordering, receiving, concurrency | 3 | 14 Submission gate | 0.5 |
| 7 UI foundation | 1.25 | **Total** | **19.75** |

**Global criteria (every phase):** CLAUDE.md standing instructions followed; lint passes on touched
workspaces (from Phase 1 on); no secrets in tracked files; nothing out of scope (SPECIFICATION.md
§10); no commit, push, deploy or external resource without approval; the final report lists files,
decisions, commands, actual results and blockers; each phase's test IDs are passing.

---

## Phase 0 · Planning

- [x] Six planning files created
- [x] All 23 decisions final (SPECIFICATION.md §11); Code0 review incorporated as CR-01 to CR-28
- [x] All 18 BRs traceable to enforcement and tests; 35 endpoints; 79 test cases
- [ ] Developer approval to start Prompt 1

## Phase 1 · Foundation + basic CI (1.5 h)

**Deliverable:** runnable skeleton, tooling, basic CI, and a deploy smoke-test plan.

- [ ] Check the local `node -v`; choose a Node LTS compatible with all dependencies; write it to `.nvmrc` and `engines`
- [ ] npm workspaces (`client`, `server`), one committed root `package-lock.json`; root scripts `dev`, `lint`, `format`, `test`, `build`
- [ ] `.gitignore`: `.env*` (except `.env.example`), `node_modules`, build output, and the two planning PDFs **by exact filename**
- [ ] `.env.example` for each workspace; startup env validation with Zod (`JWT_SECRET` ≥ 32 chars and not the placeholder; `CORS_ORIGINS` required; `TRUST_PROXY` a hop count or false)
- [ ] `app.js` / `server.js` split; Express 5; Pino with redaction; Helmet; CORS allowlist; JSON body limit; `trust proxy` from env; 404 handler and central error handler producing the envelope
- [ ] Startup replica-set check producing `CONFIG_ERROR` (D-08)
- [ ] `runInTransaction` helper (D-08); test harness: `MongoMemoryReplSet` global setup, `deleteMany` between tests, file parallelism disabled
- [ ] `GET /api/v1/health` (liveness, always 200) `{status, db, registrationEnabled}`; `GET /api/v1/ready` (readiness, 200 or 503)
- [ ] Vite + React client boots, with Tailwind and the Inter font
- [ ] `.github/workflows/ci.yml`: `npm ci`, lint, test, client build on the `.nvmrc` Node (it runs on GitHub only after an approved push)
- [ ] Skeleton smoke-test checklist (`docs/deployment.md`): Render + Atlas health with DB ping, Vercel build, CORS, `req.ip` check for `TRUST_PROXY`. Running it needs approval
- [ ] Verified: `npm install`, `npm run lint`, `npm test` (SYS-01, SYS-02, SYS-03), `npm run build`; health responds locally
- [ ] CLAUDE.md "Commands" section filled with the real commands

**Developer gate:** optionally run the skeleton smoke test (with approval); optional Code0 check of module boundaries on real code.

## Phase 2 · Models and seed (1.5 h)

- [ ] User (status enum, `isDemoAccount`), Vendor, Product (`taxRateBps`, `vendorId` immutable), PurchaseOrder (items, receipts with normalized lines and `statusAfter`), ActivityLog, Counter, all per SPECIFICATION.md §3
- [ ] Enums, D-22 limits, safe-integer validators, timestamps, indexes; `passwordHash` has `select: false` and is stripped in `toJSON`
- [ ] Indexes awaited in tests (`Model.init()`)
- [ ] `scripts/seed.js`: idempotent upserts, env passwords (refuses to run without them), no drops; synthetic vendors, products with initial stock, and the four `isDemoAccount` users; prints no passwords
- [ ] Verified: model/index tests pass; seed run twice against a disposable replica-set DB gives the same counts; `git status` shows no secrets

## Phase 3 · Auth and users (1.5 h)

- [ ] register / login / me / logout; `GET/POST /users`, role and status endpoints
- [ ] HS256 pinned, 2 h expiry, `{sub}` payload; per-request user load requiring ACTIVE
- [ ] Password policy (12 chars to 72 bytes); dummy-hash login; status errors only after the password verifies; generic 202 register; registration off by default
- [ ] Separate rate limits for login and register
- [ ] Self-change, protected-account and last-admin guards (with the `user-admin-guard` serialization), each audited in a transaction
- [ ] Verified: AUTH-01–13, USR-01–06 pass; manual login as each role, plus one denied action each

## Phase 4 · Vendors and products (1.5 h)

- [ ] Endpoints per SPECIFICATION.md §7; `/products/low-stock` registered before `/products/:id`
- [ ] Strict validation, pagination, escaped search, allowlisted filters and sort, `orderable` filter
- [ ] Eligibility lock helper (D-13, CR-14); used for product create and restore
- [ ] Archive does not cascade; restore blocked under an archived vendor; `vendorId` and `stockQuantity` immutable after creation
- [ ] Every mutation audited in its transaction
- [ ] Verified: VP-01–13 pass (VP-10's "cannot be added to a new PO" assertion is completed in Phase 5)

## Phase 5 · PO creation (1.5 h)

- [ ] `calculateTotals` (BigInt, half-up, safe-integer guard) and the transition table, as pure modules
- [ ] Create, list, detail, edit (requires `version`), submit, cancel; D-12 ownership; D-14 snapshots; D-23 delivery date
- [ ] PO number from the `po-<YYYY>` counter (IST) inside the create transaction; eligibility lock at create, edit and submit
- [ ] Verified: PO-01–17 pass, except the parts that need later endpoints (PO-10 at order; PO-17 receive part), which complete in Phase 6; VP-10 completed; create a draft and inspect the stored document (totals, snapshot, number)

**Developer gate:** Code0 activity 2 (backend PO trace).

## Phase 6 · Approval, ordering, receiving, concurrency (3 h)

- [ ] approve and reject per the approval policy; order with the eligibility lock; all audited
- [ ] Receive per BUSINESS_RULES.md §5: normalized-line idempotency, over-receipt check, derived status, PO + stock + audit in one transaction
- [ ] Concurrency, retry and rollback tests run repeatedly to check for flakiness
- [ ] Verified: PO-18, APR-01–06, RCV-01–13 and the remaining parts of PO-10 and PO-17 pass; stock before and after inspected for the spec example

**Developer gate:** Code0 activity 3 (debugging), only if a real bug occurs.

## Phase 7 · UI foundation (1.25 h)

- [ ] Theme: navy `#14243B` sidebar (~240 px), primary `#285CC5`, background `#F5F7FA`, success `#16836B`, warning `#D97706`, error `#DC2626`; radii 6–10 px; Inter
- [ ] shadcn/ui (JS); Axios (Bearer token; a 401 logs out); TanStack Query; auth context; `ProtectedRoute`, `RoleGuard`
- [ ] `AppLayout`, `PageHeader`, `DataTable`, `StatusBadge`, `ConfirmDialog`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `CurrencyDisplay`; rupee/paise utility with CLI-01
- [ ] Login page with generic errors and status messages; register page only when `registrationEnabled`; `/403`, `*`; a loading state that tolerates cold starts
- [ ] Verified: CLI-01, lint and build pass; desktop/mobile layout, keyboard navigation and auth errors checked manually

## Phase 8 · Functional frontend (2 h)

- [ ] Vendors and products (list, detail, forms, archive/restore; product picker shows orderable products only; initial stock on create only)
- [ ] POs: list, create, edit (sends `version`, handles `STALE_VERSION`), detail with timeline and remaining quantities; approvals queue; `ApprovalDialog`
- [ ] `ReceiveGoodsDialog`: key generated on open, reused on unchanged retries; refetch and a new key after a change (D-07)
- [ ] Inventory view (all stock, orderable flag); `/settings/users` with Add user, activate, role and status changes
- [ ] RHF + Zod; preview totals labelled "estimate", backend totals authoritative; actions by role and status; buttons disabled while pending; no mock data
- [ ] Verified manually: vendor -> product -> PO -> approve (another user) -> order -> partial -> full receive, using three roles

**Developer gate:** Code0 activity 2 (UI-to-DB trace).

## Phase 9 · Dashboard and audit (1 h)

- [ ] `/dashboard/summary`, `/dashboard/procurement-trends`, `/activity-logs` per SPECIFICATION.md §9a
- [ ] Dashboard: KPIs, status chart, trends chart, recent POs and activity, all from real APIs, with the approved labels
- [ ] Read-only `/activity` page with filters; `/inventory` low-stock alerts
- [ ] Verified: ACT-01–02 and DSH-01–04 pass; dashboard compared by hand with the seeded DB; empty and API-failure states seen

## Phase 10 · Test completion (1 h)

- [ ] Every row in TESTING_PLAN.md §3 green, or the gap explained
- [ ] Manual QA checklist (§5) done, with actual observations
- [ ] Verified: full `npm test`, lint and build output recorded in TESTING_PLAN.md §4

**Developer gate:** Code0 activity 5 (test-gap analysis).

## Phase 11 · Hardening (1 h)

- [ ] Audit report (severity, file:function) produced **before** fixes; `npm audit` reviewed
- [ ] Confirmed critical/high issues fixed, each with a regression test
- [ ] Verified: full suite rerun

**Developer gate:** Code0 activity 4 (code-quality review).

## Phase 12 · CI and deployment (0.75 h)

- [ ] CI extended: mongod binary cache; confirmed with a green run after an approved push
- [ ] `vercel.json`: SPA rewrite and CSP; Render: build/start commands, health check path `/api/v1/health` (liveness), `TRUST_PROXY` confirmed by the smoke test; env table (`REGISTRATION_ENABLED=false` in production)
- [ ] Deploy steps and a smoke-test checklist; no secrets, no paid resources, no push without approval
- [ ] Verified by the developer: deployed health and the full workflow

## Phase 13 · Documentation (0.75 h)

- [ ] README: overview, problem, demo (officer, officer2, approver credentials only; shared-demo notice), features, screenshots (developer-supplied), stack, architecture, database, workflow, rules, API, setup/env/seed, tests, security (incl. localStorage XSS, no JWT revocation), AI usage and Code0, limitations (SPECIFICATION.md §10, cold starts), future improvements, license
- [ ] README links to the root planning files; they are **not moved or duplicated** (D-18)
- [ ] OpenAPI YAML for all 36 endpoints; `docs/architecture.md`
- [ ] Code0 evidence only from developer-supplied material; missing items shown as marked placeholders
- [ ] Verified: README followed from a fresh clone

## Phase 14 · Submission gate (0.5 h)

- [ ] Rubric scorecard with repository evidence, observed and unverified items kept separate
- [ ] Final lint, test and build; `git status` clean; secret scan; limitations documented
- [ ] Interview notes: architecture, state machine, auth, money, transactions, concurrency, AI verification
- [ ] Verified by the developer: deployed app, public repo, Code0 evidence

## Commit sequence (only on approval)

foundation -> models/seed -> auth/users -> vendors/products -> PO creation -> approvals/ordering ->
receiving -> UI shell -> UI workflows -> dashboard/audit -> tests -> hardening -> CI/deploy -> docs.
Feature branches merged to `main`; no history rewriting.
