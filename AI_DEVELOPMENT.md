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

| Phase | Date | Prompt (summary) | Output | Developer decision | Independent verification |
|---|---|---|---|---|---|
| 0 | 2026-12-18 | Prompt 0: read the spec, create six planning files, list risks and decisions | 6 planning files; decision register D-01–D-23 | Round 1: approved D-01, 03, 09, 11, 16, 19; modified D-04, 05, 06, 10, 18; added mandatory items | Developer review of the findings |
| 0 (rev 1) | 2026-12-18 | Apply round-1 decisions | Endpoints 33 -> 35; planned tests 61 -> 66 | Round 2: remaining decisions approved or modified (D-02, 07, 08, 12–15, 17, 20, 22, 23) | Developer review |
| 0 (rev 2) | 2026-12-18 | Apply round-2 decisions and the Code0 review findings | All 23 decisions final; CR-01–CR-28; planned tests 66 -> 79; time plan 19.75 h | Approved; Prompt 1 authorized | Claude Code checked each Code0 finding against the planning files (classified as new / fix / existing in SPECIFICATION.md §12) and re-read all six files in full after editing |
| 1 | 2026-12-18 | Prompt 1: foundation, tooling, basic CI, smoke-test plan | npm workspaces, Express 5 skeleton, health endpoint, test harness, Vite client placeholder, `ci.yml`, `docs/deployment.md` | _pending developer approval_ | `npm run lint`, `npm test` (18/18), `npm run build` run locally; the server was started against a temporary replica set and `/api/v1/health` returned 200. The first test run caught a real bug (`PORT=0` rejected), which was fixed. CI has not run on GitHub (no push) |
| 1 (rev 1) | 2026-12-18 | Developer request: split liveness and readiness | `GET /api/v1/ready` (200/503); `/health` stays liveness; endpoints 35 -> 36; Render probe guidance in `docs/deployment.md` | _pending developer approval_ | `npm run lint`, `npm test` (20/20), `npm run build` run locally; the 503 path is tested by disconnecting the real test DB, not with a mock |
| 2 | 2026-12-18 | Prompt 2: database models and seed | 6 models, enums and limits, password schema and hashing, idempotent seed, model and seed tests | _pending developer approval_ | `npm run lint`, `prettier --check`, `npm test` (28/28), `npm run build`; seed CLI run 3 times against a temporary replica set. A first CLI check failed from a fault in my harness (`spawnSync` stalled mongod's log pipe), not the seed; rerun with async spawn. Mongoose 9 `new: true` deprecation found and replaced |
| 2 (rev 1) | 2026-12-18 | Developer corrections: vendor field rules, larger dataset, seed safeguards, coverage gaps | Seed rewritten as insert-only with production, `--confirm`, DB-name and conflict checks; 8 vendors and 24 products; field rules in SPECIFICATION.md §3; receive overflow guard in BUSINESS_RULES.md §5; `docs/seed.md` | _pending developer approval_ | `npm run lint`, `prettier --check`, `npm test` (43/43), `npm run build`; seed run 6 times through `npm run seed` against a temporary replica set; not run against Atlas. Replaced deprecated `validateSync()` in tests with `validate()` |
| 2 (rev 2) | 2026-12-18 | Developer directive: finish Phase 2 autonomously (Atlas dev DB, Git workflow) | `MONGODB_URI` pointed at `vendorflow_dev`; 4 random seed passwords generated into the ignored `server/.env`; Atlas seeded | Autonomous execution authorized by the developer | Claude Code ran every Atlas check listed in TESTING_PLAN.md §4; the developer did not perform these checks |
| 3 | 2026-12-18 | Prompt 3: authentication and RBAC (autonomous run) | Validation, auth and rate-limit middleware; JWT (HS256, 2 h); login with dummy-hash timing equalizer; registration policy; admin user management with the `user-admin-guard` serialization and demo-account protection | Autonomous execution authorized | Claude Code ran the tests (64/64), a mutation check on the admin guard, and a manual login check per seeded role on Atlas |
| 4 | 2026-12-18 | Prompt 4: vendor and product management (autonomous run) | Vendor and product APIs (13 endpoints) with strict validation, search, filters, sort allowlists, archive/restore, `orderable`/low-stock computation and the shared eligibility lock | Autonomous execution authorized | Claude Code ran the tests (78/78), a mutation check on the lock, and a read-only Atlas check |
| 5 | 2026-12-18 | Prompt 5: purchase order engine (autonomous run) | BigInt money with per-line half-up tax and safe-integer guard; single transition table; IST PO numbering from a yearly counter; draft create/list/detail/edit (versioned)/submit/cancel with eligibility lock and snapshots | Autonomous execution authorized | Claude Code ran the tests (98/98) and created, inspected and cancelled a draft on Atlas. The prompt's Code0 backend trace is a developer action (docs/CODE0_REMAINING_ACTIVITIES.md) |
| 6 | 2026-12-18 | Prompt 6: approvals, ordering and receiving (autonomous run) | Approval policy (self-approval, officer threshold), reject reason, order with eligibility lock, idempotent receiving with over-receipt, overflow guard and full rollback | Autonomous execution authorized | Claude Code ran the tests (119/119), a rollback mutation check, and an approval-to-receipt run on Atlas dev. The prompt's Code0 review of the transaction logic is a developer action (docs/CODE0_REMAINING_ACTIVITIES.md) |
| 7 | 2026-12-18 | Prompt 7: UI foundation (autonomous run) | App shell (navy sidebar, mobile sheet, user menu), shadcn/ui components, Axios + TanStack Query, auth context, route and role guards, shared table/badge/dialog/state components, money utility, login and register pages | Autonomous execution authorized | Claude Code ran lint, build and tests (CLI-01 caught a grouping bug) and checked layouts, keyboard flow and auth errors in headless Chrome. The developer's own browser check is still pending |
| 8 | 2026-12-18 | Prompt 8: frontend workflows (autonomous run) | PO list/form/detail with role- and status-aware actions, approvals queue, receiving dialog with idempotency keys, vendor, product, inventory and user pages, lazy routes | Autonomous execution authorized | Claude Code ran lint, build and tests and a 16-step headless browser run of the full workflow on Atlas dev; its screenshot review found and fixed a mobile overflow. The developer's own browser check and the Code0 UI-to-database trace are still pending |
| 9 | 2026-12-18 | Prompt 9: dashboard and activity logs (autonomous run) | Summary, trends and activity-log endpoints per §9a; dashboard with KPIs, two charts with table views, recent POs and activity; read-only activity page; route error page | Autonomous execution authorized | Claude Code ran the tests (145 in total), two mutation checks, a read-only comparison of every dashboard figure with Atlas dev, and a headless browser check that found and fixed three UI bugs |
| 10 | 2026-12-18 | Prompt 10: comprehensive testing (autonomous run) | Test-gap analysis against the plan, rules and route table; REG-01–07 and CLI-02–03; client text limits aligned with the API | Autonomous execution authorized | Claude Code ran the full suite three times (132 server, 25 client), two mutation checks, and two headless QA items. The Code0 test-gap analysis (activity 4) is a developer action and can be compared with TESTING_PLAN.md §2 "Regression gaps" |
| 11 | 2026-12-18 | Prompt 11: security and code-quality audit (autonomous run) | Audit report before fixes (docs/SECURITY_AUDIT.md); CSP, security headers and SPA fallback in `client/vercel.json`; user emails in activity metadata limited to admins | Autonomous execution authorized | Claude Code ran `npm audit`, the full suite (133 server, 27 client), a failing-first regression test, a mutation check, and the production build under the real CSP in headless Chrome. The independent Code0 code-quality review is a developer action |
| 12 | 2026-12-18 | Prompt 12: CI/CD and deployment configuration (autonomous run) | CI hardening, `render.yaml`, build-time API URL guard, client IP in request logs, deployment steps and smoke test | Autonomous execution authorized | Claude Code ran the full suite (134 server, 27 client), a clean-clone Render build simulation and the build guard cases. It did not deploy: that needs the developer's Atlas, Render and Vercel accounts |

## Code0 activities

Status (as reported by the developer): Code0 is installed in VS Code. Its evidence-export process
is still being verified manually.

| # | Activity | When | Actual prompt | Findings | Accepted / rejected | Independent verification | Outcome | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1 | Architecture analysis (read-only) | 2026-12-18, on the planning documents, before any code | _To be transcribed from the developer's Code0 screenshots_ | Architectural inconsistencies, authentication risks, transaction and concurrency risks, missing tests, maintainability improvements (itemized as CR-01–CR-28 in SPECIFICATION.md §12) | All findings accepted. Three corrected errors in the earlier plan (CR-17, CR-22, CR-25). Items under "scope limitations" accepted as documented limitations, not features (CR-28) | Developer performed the review. Claude Code checked each finding against the then-current planning files before applying it | **Architectural decisions updated; implementation verification pending.** No defects fixed and no tests run yet, because no code exists | Developer-held Code0 screenshots; to be copied to `docs/evidence/code0/` |
| 2 | PO function tracing | after Phase 5, again after Phase 8 | _TBD_ | _TBD_ | _TBD_ | trace UI -> API -> service -> MongoDB; inspect network and stored document | _TBD_ | _TBD_ |
| 3 | Real debugging | only if a real bug occurs | _TBD_ | _TBD_ | _TBD_ | reproduce, minimal fix, regression test | _TBD_ | _TBD_ |
| 4 | Code quality review | Phase 11 | _TBD_ | _TBD_ | _TBD_ | inspect services, transactions, authorization | _TBD_ | _TBD_ |
| 5 | Testing gap analysis | Phase 10 | _TBD_ | _TBD_ | _TBD_ | compare with BUSINESS_RULES.md; run added tests | _TBD_ | _TBD_ |

Note: activity 1 reviewed the planning documents. A Code0 architecture check on real code after
Phase 1 is optional and would be recorded as its own entry.

### Code0 prompts (from the playbook; run in Code0, not Claude Code)

1. **Architecture:** Analyze repository module boundaries, database relationships, auth, API lifecycle, separation of concerns and missing validation. Reference actual files/functions. Do not modify files.
2. **Tracing:** Trace PO creation from React form through Axios, Express route, middleware, controller, service and Mongoose persistence. Identify validations and duplicated logic. Do not modify files.
3. **Debugging:** Investigate this actual reproducible issue: [insert issue]. Trace the root cause, propose the smallest fix and regression test. Avoid unrelated changes.
4. **Code quality:** Review PO, approval and inventory services for readability, duplication, authorization, error handling, transactions and concurrency. Rank findings by severity and cite files. Do not modify before review.
5. **Test gaps:** Compare tests with implemented business rules. Identify missing authorization, transition, concurrency and integrity cases. Prioritize by business impact; avoid redundant tests.
