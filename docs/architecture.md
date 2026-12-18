# Architecture

VendorFlow is a modular monolith: one React single-page app and one Express API over one MongoDB
replica set. The design decisions behind it are in [SPECIFICATION.md §11](../SPECIFICATION.md);
the business rules in [BUSINESS_RULES.md](../BUSINESS_RULES.md).

## System

```mermaid
flowchart LR
  B[Browser<br/>React SPA] -- "HTTPS JSON /api/v1<br/>Bearer JWT" --> A[Express 5 API]
  A -- "Mongoose<br/>sessions + transactions" --> M[(MongoDB<br/>replica set)]
  V[Vercel<br/>static + CSP] -. serves .-> B
  R[Render] -. runs .-> A
  AT[Atlas M0] -. hosts .-> M
```

| Part     | Technology                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| Client   | React 19, Vite, Tailwind 4, shadcn/ui (JS), React Router, TanStack Query, Axios, React Hook Form + Zod, Recharts |
| API      | Node 24, Express 5, Mongoose 9, Zod, jsonwebtoken (HS256), bcrypt, Pino, Helmet, CORS, express-rate-limit        |
| Database | MongoDB replica set (Atlas in deployment, `MongoMemoryReplSet` in tests)                                         |
| Quality  | Vitest, Supertest, ESLint, Prettier, GitHub Actions, OpenAPI ([openapi.yaml](../server/src/docs/openapi.yaml))   |

## API layers

```mermaid
flowchart TD
  R[routes/] --> MW["middleware/<br/>authenticate · authorize(roles) · validate(Zod)"]
  MW --> C["controllers/<br/>HTTP in, envelope out"]
  C --> S["services/<br/>business rules, transactions, audit"]
  S --> MO["models/<br/>schemas, indexes, serialization"]
  S --> U["utils/<br/>money (BigInt) · transaction · time (IST)"]
```

- **Routes** wire a path to middleware and one controller. Static paths come before
  parameterized ones (`/products/low-stock` before `/products/:id`).
- **Middleware** authenticates (reloads the user on every request, so a deactivation applies at
  once), checks the role, and validates params, query and body with strict Zod schemas. The role
  check runs before validation, so a forbidden caller learns nothing about the body format.
- **Controllers** only translate HTTP: read `req.valid`, call a service, send
  `{ success, data, message }`.
- **Services** hold every business rule: the PO state machine (`poPolicy.js`), approval policy,
  eligibility, money, receiving and idempotency, user administration and the audit log.
- **Models** hold schemas, indexes and JSON serialization (the password hash is never serialized).
- `app.js` builds the app; `server.js` checks the environment and the replica set, connects, and
  listens. Tests import `app.js` only.

## One mutation, end to end

Approving a purchase order, as an example:

```mermaid
sequenceDiagram
  participant UI as PoDetailPage
  participant API as POST /purchase-orders/:id/approve
  participant S as poWorkflow.service
  participant DB as MongoDB
  UI->>API: Bearer token
  API->>API: authenticate (reload user)
  API->>S: approvePurchaseOrder(user, id)
  S->>DB: runInTransaction(session)
  S->>DB: load PO (session)
  S->>S: policy: status, not the creator, officer threshold
  S->>DB: findOneAndUpdate({_id, status: PENDING_APPROVAL}) (session)
  S->>DB: ActivityLog.create([PO_APPROVED]) (session)
  DB-->>S: commit (both writes or neither)
  S-->>API: updated PO
  API-->>UI: 200 { success, data }
  UI->>UI: invalidate queries, toast
```

- **Transactions:** every mutation and its audit entry go through `runInTransaction(fn)`, which
  uses `session.withTransaction` and retries transient errors. `fn` is retry-safe: no side effects
  outside the database and no response sent from inside it.
- **Conditional writes:** status changes filter on the expected status. Two concurrent actions on
  one PO write the same document; one retries, sees the new status and gets 409
  `INVALID_TRANSITION`. Draft edits also filter on the client's `version` (409 `STALE_VERSION`).
- **Eligibility lock:** creating, editing, submitting and ordering a PO write to the vendor and
  product documents inside the transaction. A concurrent archive therefore conflicts and is
  serialized, which a plain read inside a snapshot would not do.
- **Receiving:** one transaction updates the PO (filtered on status and on the idempotency key
  not yet being recorded), increments stock with an overflow guard, and writes the audit entry. A
  repeated key replays the stored receipt.

## Data

| Collection       | Holds                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------- |
| `users`          | name, unique email, bcrypt hash (never returned), role, status, `isDemoAccount`             |
| `vendors`        | unique `vendorCode`, contact details, address, `ACTIVE`/`ARCHIVED`                          |
| `products`       | unique `sku`, `vendorId` (fixed), price in paise, tax in basis points, stock, reorder level |
| `purchaseorders` | `poNumber`, status, `version`, line snapshots with server-computed totals, receipts         |
| `activitylogs`   | append-only audit: actor, action, entity, allowlisted metadata                              |
| `counters`       | the yearly PO sequence (`po-<IST year>`) and the user-admin guard                           |

Money is integer paise everywhere. Line tax is computed per line with half-up rounding in BigInt,
and every result is checked to be a safe integer (BUSINESS_RULES.md §3). PO lines snapshot the
product name, SKU, unit, price and tax rate, so later product edits never change an existing PO.

## Client

- `routes/router.jsx`: one route table. Feature pages load lazily; `ProtectedRoute` requires a
  session and `RoleGuard` hides role-restricted pages (the API still enforces every rule).
- `features/*`: one folder per area (auth, purchase orders, vendors, products, users, dashboard,
  activity). `components/ui` holds shadcn primitives; `components/shared` the app's own table,
  dialogs, badges and states.
- Server state lives in TanStack Query. Mutations invalidate the affected queries and show a toast.
- `lib/api.js`: an Axios instance with the bearer token. Any 401 on an authenticated call clears
  the token and returns to sign-in with a "session ended" notice.
- `lib/permissions.js` mirrors the server's role and status rules only to hide actions the API
  would refuse.
- `client/vercel.json`: SPA fallback, CSP (`script-src 'self'`) and security headers.

## Operations

- `GET /api/v1/health` (liveness) and `GET /api/v1/ready` (readiness): see
  [deployment.md](deployment.md#which-probe).
- Logs are Pino JSON with the client `ip`; authorization headers and cookies are redacted, and
  request bodies are never logged.
- CI runs install, lint, format, both test suites and the build on every PR and push to `main`.
