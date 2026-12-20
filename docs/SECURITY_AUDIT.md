# Security and maintainability audit (Phase 11)

Performed by Claude Code on 2026-12-18 against SPECIFICATION.md (§2 security, §6 auth, §7 API, §11
decisions) and BUSINESS_RULES.md. Written **before** any fix; the status column was updated when each
fix landed. A later independent Code0 test-gap and code-quality review (Code0 activity 4 in
AI_DEVELOPMENT.md) found further issues; they and their fixes are recorded there.

## Method

- Read every middleware, the auth, user and activity services, the env and logger config, and the
  route table, and compared each with the spec.
- Searched the server for raw `req.body` / `req.query` / `req.params` use outside the validator,
  `new RegExp`, `$where` and unescaped `$regex`, and the client for `dangerouslySetInnerHTML`,
  `innerHTML`, `eval` and `console` calls. None found apart from the two escaped searches.
- `npm audit` (all dependencies, and with `--omit=dev`): **0 vulnerabilities**.
- Earlier phases' tests already cover token algorithm pinning, login enumeration and timing, rate
  limits, log redaction, transactions, idempotency and concurrency (TESTING_PLAN.md §3). Phase 10 added
  the authentication and role sweep over all 36 endpoints (REG-01, REG-02).

## Findings

| ID   | Severity | Where                                                                                             | Finding                                                                                                                                                                                                               | Status                                                                                                               |
| ---- | -------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| F-01 | High     | `client/` (no `vercel.json`)                                                                      | The SPA would be deployed with no Content-Security-Policy, although the spec requires one (CR-09). The CSP is the main mitigation for the accepted localStorage token risk (D-05).                                    | Fixed: `client/vercel.json` with a strict CSP (`script-src 'self'`, no inline script) and security headers           |
| F-02 | Medium   | `server/src/services/activity.service.js` `listActivityLogs`; `dashboard.service.js` `getSummary` | `USER_CREATED` metadata holds the new user's email. Every role can read the activity log (D-20), but the user directory is admin-only (AUTH-11), so officers and approvers could collect user emails through the log. | Fixed: emails in user-record metadata are removed for non-admin readers; the stored entry is unchanged (test SEC-01) |
| F-03 | Medium   | `client/` (no `vercel.json`)                                                                      | No SPA fallback: on Vercel, reloading or opening a deep link such as `/purchase-orders/<id>` would return 404.                                                                                                        | Fixed: rewrite to `index.html` in `client/vercel.json`                                                               |
| F-04 | Low      | `server/src/middleware/error.js` `errorHandler`                                                   | A Mongoose `ValidationError` (input that passes Zod but fails the schema) becomes 500. The Zod schemas mirror the models, so this would indicate a bug; logging it as 500 is the right signal.                        | Accepted, no change                                                                                                  |
| F-05 | Low      | `server/src/middleware/rateLimit.js`                                                              | Login and registration limits are per IP and in memory per instance, so they reset on restart and do not limit per account.                                                                                           | Accepted; documented limitation (SPECIFICATION.md §10)                                                               |
| F-06 | Low      | `client/src/lib/api.js`                                                                           | The JWT lives in localStorage and logout does not revoke it (D-05, 2 h expiry).                                                                                                                                       | Accepted; documented limitation, mitigated by F-01                                                                   |
| F-07 | Info     | `server/src/services/purchaseOrder.service.js` `ensureCounter`                                    | The idempotent counter upsert runs outside the transaction and bumps the counter's `updatedAt` even when nothing is inserted. The sequence itself only moves inside the transaction (REG-05).                         | No change                                                                                                            |

### Checked and found sound

- **Auth:** HS256 pinned; payload `{ sub }`; 2 h expiry; the user is reloaded on every request, so
  deactivation applies at once; login runs bcrypt for unknown emails; account status only after the
  password verifies; registration off by default and generic.
- **RBAC:** role checks run before validation on every buyer-only route (REG-02); per-record rules
  (creator, self-approval, threshold) are in the services.
- **Input:** every route validates params, query and body with strict Zod schemas; repeated query
  keys become arrays and fail validation; search text is regex-escaped; JSON body limit 100 kB.
- **Secrets and config:** `JWT_SECRET` must be at least 32 characters and not the placeholder;
  `TRUST_PROXY` is a hop count; CORS is an explicit allowlist.
- **Logging:** pino redacts `authorization` and cookies; request bodies are never logged; 500s return
  a generic message without a stack.
- **Transactions, concurrency, idempotency:** conditional writes, eligibility lock, per-PO
  idempotency keys and rollbacks are covered by RCV-07 to RCV-11, VP-13, APR-06, USR-05 and REG-03 to
  REG-06.

## Maintainability notes (no change made)

- Module boundaries hold: routes → middleware → controllers → services → models. Business rules
  live only in services. No controller holds logic beyond mapping HTTP.
- Small duplication: the "orderable" filter (`isActive` and an active vendor) is built in both
  `product.service.js` and `dashboard.service.js`, and `USER_FIELDS = 'name role'` is declared in
  two services. Each is one line; extracting them would add indirection for no behaviour gain.
- The dashboard summary scans committed POs per request (marked `shortcut:` in the code).
