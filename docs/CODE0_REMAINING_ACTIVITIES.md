# Code0 activities still to be done by the developer

Code0 (`frigga.code0` VS Code extension) offers only interactive editor commands: no CLI, API or
MCP interface. Claude Code therefore cannot run it, and none of the activities below has been
performed yet. Nothing in this repository should describe them as done until the developer has
run them and recorded the real output.

## How to record each activity

1. Open the repository in VS Code with Code0 signed in, on an up-to-date `main`.
2. Paste the prompt below into Code0 and let it read the files it names.
3. Save the raw output (or screenshots with no secrets in view) under `docs/evidence/code0/`,
   named `NN-<topic>.md` or `.png`.
4. Fill the matching row of the Code0 table in [AI_DEVELOPMENT.md](../AI_DEVELOPMENT.md): date,
   what Code0 found, what you accepted or rejected and why, and the follow-up commit or PR.
5. For each finding you accept, fix it on a feature branch with a test, as for any other change.

## 1. Authentication and authorization security review

```text
Review the VendorFlow server's authentication and authorization for security defects.
Read server/src/middleware/auth.js, server/src/utils/token.js, server/src/utils/password.js,
server/src/services/auth.service.js, server/src/services/user.service.js,
server/src/middleware/rateLimit.js, server/src/config/env.js and every file in server/src/routes/.
Check: JWT algorithm pinning and expiry; whether a deactivated or role-changed user keeps access;
login timing and error uniformity for unknown email vs wrong password; registration exposure;
rate-limit coverage; every route's role guard against BUSINESS_RULES.md; the last-admin and
self-change protections; anything logged that could contain a password or token.
List each finding with file, line, severity and a concrete exploit or failure scenario.
```

## 2. Transaction and purchase-order logic review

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

## 3. End-to-end function tracing

```text
Trace one purchase order through VendorFlow from the HTTP request to MongoDB and back:
create -> submit -> approve -> order -> receive (partial) -> receive (rest).
For each step name the route, middleware, validator, controller, service function, the MongoDB
documents written (PurchaseOrder, Product, ActivityLog, Counter) and the response shape.
Point out any step where the code differs from SPECIFICATION.md or BUSINESS_RULES.md.
```

After Phase 8, repeat this trace starting from the React page and its network requests.

## 4. Testing gaps and code quality

```text
Compare server/tests/ with TESTING_PLAN.md. Report planned test IDs that have no test, tests
whose assertions are weaker than the plan states, and business rules in BUSINESS_RULES.md that no
test exercises. Then review the server code for duplication, dead code, inconsistent error codes
or naming, and functions that mix HTTP concerns into services. Rank findings by impact.
```

Claude Code's own gap analysis (Phase 10) is in TESTING_PLAN.md §2, "Regression gaps". Run Code0
without pointing it there first, then compare: agreement and anything Code0 finds that Claude Code
missed are both worth recording.
