# VendorFlow

Vendor, procurement and inventory management for a small purchasing team: vendors and their
products, purchase orders through approval, ordering and receiving, stock that follows what
arrives, and an audit trail of every change.

Built with the MERN stack for the Frigga Cloud Labs Software Developer Intern assessment.

> **Live demo:** <https://vendorflow-nine.vercel.app> (client on Vercel, API on Render's free
> plan at <https://vendorflow-api-vu7t.onrender.com/api/v1/health>, MongoDB Atlas M0). The free API
> sleeps when idle, so the first request can take about a minute; the sign-in page shows a
> "connecting" notice meanwhile. It runs on the synthetic demo seed; see
> [docs/deployment.md](docs/deployment.md). It also runs locally (see [Local setup](#local-setup)).

## Contents

[Problem](#problem) · [Features](#features) · [Demo accounts](#demo-accounts) ·
[Screenshots](#screenshots) · [Architecture](#architecture) · [Data model](#data-model) ·
[Purchase order workflow](#purchase-order-workflow) · [API](#api) · [Local setup](#local-setup) ·
[Tests](#tests) · [Security](#security) · [AI-assisted development](#ai-assisted-development) ·
[Limitations](#known-limitations) · [Future improvements](#future-improvements) ·
[Project documents](#project-documents)

## Problem

Small teams often buy through email threads and spreadsheets. Nobody can see what has been
committed, who approved what, or whether goods actually arrived, and stock figures drift. VendorFlow
gives the team one system:

- a **vendor and product catalogue** with prices and tax rates;
- **purchase orders** whose totals the server calculates, with an approval step that separates
  duty (nobody approves their own order; large orders need an approver);
- **receiving** that updates stock exactly once per delivery, even if the request is retried;
- a **dashboard** and an **audit log** so anyone can see what is committed and what happened.

## Features

| Area             | What it does                                                                                                                                                          |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in and roles | JWT sign-in; three roles (Admin, Procurement officer, Approver); every rule enforced by the API, with the UI hiding what a role cannot do                              |
| Users (Admin)    | create users, change roles, activate and deactivate; at least one active admin always remains; demo accounts are protected                                             |
| Vendors          | create, edit, archive and restore; search, filter, sort and paginate                                                                                                  |
| Products         | per-vendor catalogue with price, tax rate, opening stock and reorder level; "orderable" only when both product and vendor are active                                   |
| Purchase orders  | draft with server-computed totals (a live estimate in the form), edit with conflict detection, submit, approve or reject with a reason, order, cancel                  |
| Receiving        | partial or full receipts; over-receipt refused; safe to retry (idempotency key); stock, PO and audit entry commit together                                            |
| Inventory        | all stock, or only items at or below their reorder level                                                                                                              |
| Dashboard        | active vendors, orderable products, low stock, pending approvals, committed procurement value, received goods value, POs by status, monthly trend, recent POs and activity |
| Activity log     | read-only audit of every change, filterable by record type and action                                                                                                 |

## Demo accounts

These accounts sign in to the [live demo](https://vendorflow-nine.vercel.app). The passwords are
public on purpose: the demo holds only synthetic seed data.

| Role                | Email                         | Live demo password |
| ------------------- | ----------------------------- | ------------------ |
| Procurement officer | `officer@vendorflow.example`  | `ESKb-0tqExaBsy91zsbYOCEQ` |
| Procurement officer | `officer2@vendorflow.example` | `0DA1f1mxsPsM61jqc10UUaWf` |
| Approver            | `approver@vendorflow.example` | `TBIWqo46BLxp3DFu-t_7jdfv` |
| Admin               | `admin@vendorflow.example`    | not published      |

For a local copy, `npm run seed -- --confirm` creates the same accounts, each with the matching
`SEED_*_PASSWORD` you set in `server/.env` (see [docs/seed.md](docs/seed.md)).

Keep the admin password private on any shared instance. Try this path: sign in as the
officer, create a purchase order and submit it; sign in as the approver and approve it; back as
the officer, place the order and receive the goods in two parts; then look at Inventory, the
Dashboard and Activity.

## Screenshots

Captured from a local run with the demo seed and sample purchase orders in every status.

**Dashboard.** KPIs, POs by status and committed value by month (procurement officer):

![Dashboard](docs/screenshots/dashboard.jpg)

**Purchase orders.** Every order from draft to receipt, with search and filters:

![Purchase order list](docs/screenshots/purchase-orders.jpg)

**Approvals queue.** The approver's view of orders waiting for a decision:

![Approvals queue](docs/screenshots/approvals.jpg)

**Purchase order detail.** Lines with ordered, received and remaining quantities, server-computed totals and the audit timeline:

![Purchase order detail](docs/screenshots/po-detail.jpg)

**Receiving goods.** A partial receipt; stock rises only through receiving:

![Receive goods dialog](docs/screenshots/receive-goods.jpg)

**Inventory.** Stock on hand, with low-stock and archived states:

![Inventory](docs/screenshots/inventory.jpg)

## Architecture

```
Browser (React SPA on Vercel)
   │  HTTPS JSON /api/v1, Bearer JWT
Express 5 API (Render)  routes → auth / role / Zod validation → controllers → services → models
   │  Mongoose sessions, multi-document transactions
MongoDB Atlas (replica set)
```

- **Business rules live only in services.** Controllers translate HTTP; models hold schemas and
  indexes.
- **Every change and its audit entry commit in one transaction.** Status changes are conditional
  writes on the expected status, so concurrent actions cannot both succeed.
- **Money is integer paise**, with per-line half-up tax computed in BigInt and checked to be a
  safe integer. Rupees exist only in the UI.

More, with diagrams: [docs/architecture.md](docs/architecture.md).

| Layer    | Stack                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------- |
| Client   | React 19, Vite, Tailwind CSS 4, shadcn/ui, React Router, TanStack Query, Axios, React Hook Form, Zod, Recharts |
| API      | Node.js 24, Express 5, Mongoose 9, Zod, jsonwebtoken, bcrypt, Pino, Helmet, express-rate-limit                |
| Database | MongoDB (replica set required for transactions)                                                               |
| Quality  | Vitest, Supertest, mongodb-memory-server, ESLint, Prettier, GitHub Actions                                    |

## Data model

| Collection       | Key fields                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------- |
| `users`          | name, email (unique), password hash (never returned), role, status                             |
| `vendors`        | vendorCode (unique), name, contact, address, status                                            |
| `products`       | sku (unique), vendorId, unitPricePaise, taxRateBps, stockQuantity, reorderLevel, isActive      |
| `purchaseorders` | poNumber, status, version, item snapshots with line totals, totals, receipts                   |
| `activitylogs`   | actor, action, entity, metadata (append-only)                                                  |
| `counters`       | yearly PO number sequence                                                                      |

Full schema: [SPECIFICATION.md §3](SPECIFICATION.md).

## Purchase order workflow

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> DRAFT: edit
  DRAFT --> PENDING_APPROVAL: submit
  DRAFT --> CANCELLED: cancel
  PENDING_APPROVAL --> APPROVED: approve
  PENDING_APPROVAL --> REJECTED: reject (reason)
  APPROVED --> ORDERED: order
  ORDERED --> PARTIALLY_RECEIVED: receive (part)
  ORDERED --> RECEIVED: receive (all)
  PARTIALLY_RECEIVED --> PARTIALLY_RECEIVED: receive (part)
  PARTIALLY_RECEIVED --> RECEIVED: receive (rest)
  RECEIVED --> [*]
  REJECTED --> [*]
  CANCELLED --> [*]
```

- Only the creator or an admin edits, submits or cancels a draft.
- **Nobody approves their own PO.** A procurement officer may approve someone else's PO only below
  ₹50,000 (tax-inclusive); an approver or admin may approve any amount.
- Creating, submitting and ordering re-check that the vendor and products are still active.
  Goods already ordered can still be received if the vendor is archived afterwards.
- Received quantities can never exceed what was ordered. Each receipt carries an idempotency key,
  so a retried request is replayed rather than counted twice.

All 18 rules, with their tests: [BUSINESS_RULES.md](BUSINESS_RULES.md).

## API

36 endpoints under `/api/v1`, documented in OpenAPI 3.1:
[server/src/docs/openapi.yaml](server/src/docs/openapi.yaml) (open it in any OpenAPI viewer, for
example editor.swagger.io).

| Group           | Endpoints                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------- |
| System          | `GET /health`, `GET /ready`                                                                   |
| Auth            | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`                |
| Users (Admin)   | `GET/POST /users`, `PATCH /users/:id/role`, `PATCH /users/:id/status`                         |
| Vendors         | `GET/POST /vendors`, `GET/PATCH /vendors/:id`, `PATCH /vendors/:id/archive` and `/restore`    |
| Products        | `GET /products/low-stock`, `GET/POST /products`, `GET/PATCH /products/:id`, `/archive`, `/restore` |
| Purchase orders | `GET/POST /purchase-orders`, `GET/PATCH /purchase-orders/:id`, `/submit`, `/cancel`, `/approve`, `/reject`, `/order`, `/receive` |
| Dashboard       | `GET /dashboard/summary`, `GET /dashboard/procurement-trends`, `GET /activity-logs`           |

Responses use `{ success, data, message }` or `{ success: false, error: { code, message } }`.
Error codes: [SPECIFICATION.md §8](SPECIFICATION.md).

## Local setup

Requirements: Node.js 24 (see `.nvmrc`) and a MongoDB **replica set**. A free MongoDB Atlas
cluster works, or a local `mongod --replSet rs0` after `rs.initiate()`.

```bash
git clone https://github.com/ManavParekh13/vendorflow.git
cd vendorflow
npm install

cp server/.env.example server/.env     # then fill in the values below
cp client/.env.example client/.env

npm run seed -- --confirm               # optional: synthetic demo data (development DB only)
npm run dev                             # API on :4000, client on :5173
```

### Environment variables

**`server/.env`**

| Variable                                               | Meaning                                                                                       |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `MONGODB_URI`                                          | replica-set connection string including the database name, e.g. `.../vendorflow_dev?...`     |
| `JWT_SECRET`                                           | at least 32 random characters (`openssl rand -base64 48`)                                      |
| `CORS_ORIGINS`                                         | comma-separated client origins, e.g. `http://localhost:5173`                                  |
| `TRUST_PROXY`                                          | proxy hop count in front of the API, or `false` locally                                        |
| `REGISTRATION_ENABLED`                                 | `false` by default; `true` allows self-registration as a pending officer                       |
| `LOGIN_RATE_LIMIT_*`, `REGISTER_RATE_LIMIT_*`          | optional per-IP limits                                                                        |
| `SEED_DB_NAME`, `SEED_*_PASSWORD`                      | only for `npm run seed`; see [docs/seed.md](docs/seed.md)                                     |

**`client/.env`**: `VITE_API_URL`, the API origin without a path (the production build refuses
anything else).

The server refuses to start with a clear `CONFIG_ERROR` if a required variable is missing, the JWT
secret is weak, or the database is not a replica set.

### Commands

| Command                                   | What it does                                                         |
| ----------------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                             | API (watch mode) and client together                                 |
| `npm test`                                | server tests (in-memory replica set), then client unit tests         |
| `npm run lint` / `npx prettier --check .` | lint and formatting                                                  |
| `npm run build`                           | client production build                                              |
| `npm run seed -- --confirm`               | insert-only synthetic data; refuses production and a mismatched DB   |

The first `npm test` downloads a MongoDB binary (about 900 MB) for the in-memory replica set.

Deployment (Render, Vercel, Atlas): [docs/deployment.md](docs/deployment.md).

## Tests

| Suite  | Files | Tests | Covers                                                                                                                         |
| ------ | ----- | ----- | ------------------------------------------------------------------------------------------------------------------------------ |
| Server | 15    | 138   | auth, users, vendors and products, PO engine and state machine, approvals, receiving, concurrency, rollback, dashboard, audit, API docs |
| Client | 4     | 27    | rupee parsing, PO estimate rounding, permission mirror, IST dates, hosting CSP                                                 |

The server tests run against a real in-memory MongoDB replica set, so transactions, write
conflicts and rollbacks behave as in production. They include concurrent requests (two approvals,
two receipts with one key, archive racing an order) and forced audit failures that must roll
everything back. Every test ID traces to a rule or decision in [TESTING_PLAN.md](TESTING_PLAN.md),
which also records each run's actual output.

## Security

- **Authentication:** bcrypt hashes; HS256 JWTs with a pinned algorithm and a 2-hour expiry; the
  user is reloaded on every request, so deactivation takes effect immediately. Sign-in gives the
  same answer for an unknown email and a wrong password, and runs bcrypt in both cases.
- **Authorization:** every rule is enforced on the server; the role check runs before input
  validation; separation of duties on approval.
- **Input:** strict Zod schemas on every route (unknown fields rejected), allowlisted filters and
  sorts, regex-escaped search, a 100 kB body limit.
- **Transport and headers:** CORS allowlist, Helmet on the API, a strict CSP and security headers
  on the client (`client/vercel.json`), rate limits on sign-in and registration.
- **Secrets and logs:** secrets only in environment variables; logs redact authorization headers
  and never contain request bodies, passwords, hashes or tokens (tested).
- **Audit:** [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) lists the findings and fixes. `npm audit`
  reported 0 vulnerabilities at the time of the audit.
- **Accepted risks:** the JWT is kept in `localStorage`, so a successful XSS could read it. The CSP,
  React's escaping and the absence of third-party scripts reduce that risk. Signing out does not
  revoke an issued token before it expires.

## AI-assisted development

### Code0

I used Code0 (the `frigga.code0` VS Code extension) in five development activities. Every finding
was checked against the code before it was accepted. Details, prompts and evidence are in
[AI_DEVELOPMENT.md](AI_DEVELOPMENT.md#5-code0-activities).

1. **Architecture review of the planning documents (before any code).** Code0 found architectural
   inconsistencies, authentication risks, transaction and concurrency risks, and missing tests.
   They became review items CR-01 to CR-28 in `SPECIFICATION.md` §12, including three corrections
   to the plan (CR-17, CR-22, CR-25).
2. **Transaction and purchase-order concurrency review.** Code0 confirmed that sessions,
   conditional status transitions, version checks, idempotent receiving and integer-paise money
   hold. It found two real defects:
   - An uppercase product id passed validation but caused a 500, because the services compare ids
     as lowercase strings. It was reproduced with two failing tests first (CODE0-01, CODE0-02), then
     fixed by normalizing ids in the shared validator.
   - The IST year was read twice when creating a PO, a race at midnight on 31 December. Fixed by
     reading it once.
3. **End-to-end trace of one purchase order** (create, submit, approve, order, two receipts).
   Code0 named the route, middleware, validator, service, documents written and response shape for
   each step. It found no difference from the specification or business rules. Its notes (the
   vendor document is also written by the eligibility lock; action responses return plain ids) were
   checked in the code and accepted as intended.
4. **Test-gap analysis and code-quality review.** No planned test ID was missing, but Code0 found
   tests weaker than the plan. One was hollow: the PO-17 receive step asserted only the machine
   clock. The overflow test did not prove rollback, and the product-archive audit was never asserted.
   It also found code issues: the transition table's target statuses were unused, an oversized body
   returned 413 with a code §8 reserves for 400, and the ₹50,000 limit message was typed by hand.
   All six were fixed. The body-size fix was proven with a test that failed first (CODE0-03).
   Duplication findings (pagination, `ensureCounter`, two status-change paths) were recorded.
5. **Refactor written by Code0.** I asked Code0 to remove the duplication it had flagged. It
   proposed a diff, I approved it, and Code0 applied it: the purchase-order and product lists now
   use the shared `paginate()` (with a new `select` option), and `ensureCounter` lives once in
   `models/Counter.js` instead of being copied into two services. Code0 ran lint and the tests;
   I re-ran lint, format, build and the full suite (server 138, client 27) and checked that every
   caller still passes a sort.

### Developer ownership and AI accountability

VendorFlow was developed through a developer-directed, AI-assisted engineering workflow rather than autonomous code generation alone.

The developer actively contributed to:

- Problem identification, requirement analysis and feature prioritization.
- Technology selection, system architecture and database design.
- Business rule definition and technical decision-making.
- Structured prompt engineering and phased implementation planning.
- Evaluation of AI-generated recommendations and proposed changes.
- Defect analysis, corrective decisions and regression verification.
- GitHub workflow, documentation and application validation.

Code0 contributed to architectural analysis, debugging, code exploration, testing and direct refactoring.

The developer retained ownership of the project's technical direction, acceptance criteria and engineering decisions, with an emphasis on understanding the architecture, business logic and implementation rather than simply accepting AI-generated output.

Following the Code0-assisted refactoring, the developer independently reran the verification suite:

| Verification | Result |
|---|---|
| Server tests | 138 passed |
| Client tests | 27 passed |
| **Total automated tests** | **165 passed** |
| Linting | Passed |
| Formatting | Passed |
| Production build | Passed |

Detailed AI-assisted activities, developer decisions, verification outcomes and supporting evidence are available in [AI_DEVELOPMENT.md](AI_DEVELOPMENT.md).

## Known limitations

- Out of scope: cancelling an order that has already been placed, short-closing a partly received
  order, reopening a rejected order, reducing stock (consumption), payments, multi-tenancy,
  refresh tokens.
- Stock only increases through receiving after the opening stock is set.
- Single currency (INR); tax rates are illustrative and not GST-compliant.
- Rate limits are per IP and kept in memory, so they reset on restart and are per instance.
- Concurrent POs for the same vendor serialize through transaction retries; fine at this scale.
- The dashboard summary scans committed POs on each request.
- The free API host cold-starts after idling.

## Future improvements

- Refresh tokens in httpOnly cookies, and token revocation on sign-out.
- Short-close and cancel-after-order, with matching stock and audit rules.
- Stock adjustments and consumption with reasons, and a stock movement ledger.
- Stored dashboard rollups instead of a per-request scan.
- A shared rate-limit store (Redis) for multiple instances.
- End-to-end browser tests in CI (Playwright) and visual regression checks.
- Email notifications for pending approvals.
- Merge the two status-change-and-audit paths that Code0 flagged (the other duplication it found
  was removed in activity 5).

## Project documents

| Document                                                   | Contents                                                    |
| ---------------------------------------------------------- | ----------------------------------------------------------- |
| [SPECIFICATION.md](SPECIFICATION.md)                       | scope, architecture, data model, API, decisions             |
| [BUSINESS_RULES.md](BUSINESS_RULES.md)                     | rules BR-01 to BR-18, state machine, money, approval, receiving |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)           | the phased build plan                                        |
| [TESTING_PLAN.md](TESTING_PLAN.md)                         | every test case, traceability and recorded results           |
| [AI_DEVELOPMENT.md](AI_DEVELOPMENT.md)                     | AI usage log                                                 |
| [docs/architecture.md](docs/architecture.md)               | diagrams and layer responsibilities                          |
| [docs/deployment.md](docs/deployment.md)                   | deployment steps and smoke test                              |
| [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md)           | audit findings and fixes                                     |

## License

[MIT](LICENSE)
