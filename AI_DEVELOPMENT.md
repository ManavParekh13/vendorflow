# VendorFlow — AI-Assisted Engineering & Development Record

## 1. Development Philosophy

VendorFlow was developed through a **developer-directed, specification-driven, AI-assisted engineering workflow**, with an emphasis on software correctness, maintainability, security and practical business requirements.

The development approach combined structured engineering decisions, phased implementation, automated testing, continuous integration and AI-assisted code analysis.

**Code0 (`frigga.code0`) was actively integrated into five engineering activities**, spanning architecture validation, concurrency analysis, execution-flow tracing, testing improvements and direct code refactoring.

The objective was not simply to generate functional code using AI, but to leverage AI tools to improve engineering decisions, identify hidden defects, validate business logic and deliver a reliable application.

## 2. Developer Ownership

The developer retained responsibility for the project's technical direction, requirements, engineering decisions, acceptance criteria and final submission.

### Developer Contributions

| Engineering Area | Developer Involvement |
|---|---|
| Problem Identification | Defined the procurement and inventory management problem and application scope |
| Requirements Engineering | Established functional requirements, user roles, business rules and acceptance criteria |
| Architecture | Directed technology selection, application structure and database design |
| Technical Decisions | Reviewed and finalized 23 documented engineering decisions (D-01–D-23) |
| Implementation Planning | Established a structured 15-phase development roadmap |
| AI Tool Direction | Defined prompts, implementation constraints and expected outcomes |
| Code0 Integration | Initiated and directed five distinct engineering activities |
| Engineering Review | Evaluated findings, approved corrections and prioritized improvements |
| Quality Assurance | Established verification requirements and reviewed reported outcomes |
| Version Control | Defined feature-branch, pull-request and CI requirements |
| Refactoring | Reviewed and approved Code0-generated code modifications |
| Final Delivery | Retained responsibility for application validation and submission |

AI tools accelerated implementation and analysis, while the developer established the engineering direction and evaluated the resulting outcomes.

## 3. AI-Assisted Engineering Workflow

The development workflow followed a structured engineering process:

```mermaid
flowchart TD
    A[Developer Defines Requirements] --> B[Architecture and Business Rules]
    B --> C[Code0 Architecture Review]
    C --> D[Developer Evaluates Findings]
    D --> E[AI-Assisted Implementation]
    E --> F[Automated Testing and CI]
    F --> G[Code0 Code Analysis]
    G --> H[Defect and Test-Gap Identification]
    H --> I[Developer Evaluates Corrections]
    I --> J[Implementation and Refactoring]
    J --> K[Regression Verification]
    K --> L[Pull Request and CI Validation]
    L --> M[Final Application]
```

### Engineering Principles

- Requirements and business rules take precedence over AI-generated suggestions.
- AI-generated findings must be checked against the actual implementation.
- Confirmed defects should be reproduced through regression tests where practical.
- Code modifications must preserve approved application behaviour.
- Security, data integrity and transaction correctness must not be compromised.
- Refactoring must provide measurable maintainability benefits.
- Changes must pass applicable verification and CI checks.
- Rejected or deferred recommendations must have a documented rationale.
- AI usage and verification evidence must accurately represent completed activities.

## 4. Code0 Integration

Code0 was used as an active engineering assistant throughout the development lifecycle, supporting both analytical and implementation-oriented activities.

### Code0 Usage Overview

| Activity | Engineering Capability | Outcome |
|---|---|---|
| 01 — Architecture Review | Architectural reasoning and risk analysis | 28 documented review items |
| 02 — Transaction Analysis | Debugging and concurrency analysis | 2 implementation defects corrected |
| 03 — Function Tracing | Code exploration and system understanding | Complete purchase order lifecycle validated |
| 04 — Quality Analysis | Test-gap identification and code review | 6 testing and implementation deficiencies corrected |
| 05 — Implementation & Refactoring | Code generation and modification | 2 areas of duplicated logic consolidated |

**Total Code0 activities completed: 5**

These activities addressed actual development requirements and produced verifiable engineering outcomes.

## 5. Code0 Activities

### Activity 01 — Architecture and Requirements Validation

**Date:** 18 December 2026

**Development Stage:** Pre-implementation

**Code0 Mode:** Read-only architectural analysis

#### Objective

Identify architectural inconsistencies, missing requirements, security vulnerabilities and database integrity risks before implementation.

#### Scope

Code0 analysed the six initial planning documents, covering:

- Application architecture.
- Database relationships.
- Authentication and authorization.
- Purchase order state transitions.
- Transaction boundaries.
- Implementation sequencing.
- Business rules.
- Testing requirements.

#### Key Findings

| Area | Finding |
|---|---|
| User Management | Pending and deactivated accounts were not sufficiently distinguishable |
| Authorization | Last-administrator protection was vulnerable to concurrent write skew |
| Vendor Management | Archived-vendor eligibility rules contained inconsistencies |
| Authentication | Password policy and login timing protections required clarification |
| JWT Security | Explicit algorithm restrictions and content security policies were required |
| Database Integrity | Concurrent vendor and product eligibility checks required stronger protection |
| Transactions | Session propagation and retry behaviour required explicit rules |
| Testing | Shared test database behaviour and missing edge-case coverage required attention |
| Maintainability | Route ordering, unnecessary complexity and implementation sequencing required refinement |

#### Engineering Decisions and Outcomes

The developer evaluated the architectural review and incorporated its findings into the approved planning documents.

- 28 review items documented as CR-01–CR-28.
- Three explicit planning errors corrected: CR-17, CR-22 and CR-25.
- User account lifecycle clarified.
- Authentication safeguards strengthened.
- Transaction and concurrency requirements refined.
- Testing requirements expanded.
- Scope limitations explicitly documented.

Subsequent implementation checks confirmed safeguards including administrator-operation serialization, dummy-hash login verification, HS256 restrictions, separate account statuses, demo-account identification and vendor/product eligibility locks.

**Outcome:** Architectural risks were addressed before implementation, reducing the likelihood of structural rework.

**Reference:** [SPECIFICATION.md](SPECIFICATION.md), §12.

**Evidence:** [Screenshot 1](docs/evidence/code0/01-planning-review-1.png) · [Screenshot 2](docs/evidence/code0/01-planning-review-2.png) · [Screenshot 3](docs/evidence/code0/01-planning-review-3.png) · [Screenshot 4](docs/evidence/code0/01-planning-review-4.png) · [Screenshot 5](docs/evidence/code0/01-planning-review-5.png) · [Screenshot 6](docs/evidence/code0/01-planning-review-6.png)

---

### Activity 02 — Transaction Integrity and Concurrency Analysis

**Date:** 21 December 2026

**Development Stage:** Post-implementation review

**Code0 Mode:** Code analysis and debugging

#### Objective

Evaluate the correctness of critical procurement operations under concurrent requests, transaction retries and financial constraints.

#### Scope

- MongoDB session propagation.
- Transaction callback safety.
- Conditional status transitions.
- Optimistic version checks.
- Receipt idempotency.
- Concurrent inventory receiving.
- Stock overflow prevention.
- Integer-paise monetary calculations.

#### Defect 01 — ObjectId Normalization

Code0 identified an inconsistency between identifier validation and downstream service behaviour.

Uppercase hexadecimal identifiers passed validation but could cause:

- HTTP 500 responses during purchase order creation or editing.
- Incorrect HTTP 422 responses during receiving.
- Duplicate-product validation inconsistencies.

**Resolution:** Normalize valid identifiers to lowercase within the shared ObjectId validator.

**Verification:** Regression tests `CODE0-01` and `CODE0-02` reproduced HTTP 500 failures before the correction and passed afterwards.

#### Defect 02 — Purchase Order Year-Boundary Race Condition

Code0 identified that the purchase order creation workflow calculated the IST calendar year twice.

A request crossing midnight on 31 December could use inconsistent year values during counter initialization and purchase order number generation.

**Resolution:** Calculate the IST year once and reuse it throughout the operation.

**Verification:** Source-level and implementation-diff review. A dedicated midnight-boundary automated test was not implemented.

#### Engineering Outcome

- Two genuine implementation defects corrected.
- Identifier handling made consistent across API routes.
- Purchase order numbering made more reliable.
- Two targeted regression tests introduced.
- Existing transaction and concurrency safeguards reviewed.

**Evidence:** [Screenshot 1](docs/evidence/code0/02-po-concurrency-review-1.png) · [Screenshot 2](docs/evidence/code0/02-po-concurrency-review-2.png) · [Screenshot 3](docs/evidence/code0/02-po-concurrency-review-3.png)

---

### Activity 03 — End-to-End Function Tracing

**Date:** 21 December 2026

**Development Stage:** Application workflow validation

**Code0 Mode:** Code exploration and execution-flow analysis

#### Objective

Understand and validate how a purchase order progresses through the application, from the initial HTTP request to database operations and the resulting response.

#### Workflow Analysed

```mermaid
flowchart LR
    A[Create] --> B[Submit]
    B --> C[Approve]
    C --> D[Order]
    D --> E[Partial Receipt]
    E --> F[Final Receipt]
```

For each operation, Code0 identified:

- API route and HTTP method.
- Authentication and authorization middleware.
- Request validation.
- Controller and service functions.
- Database documents affected.
- Transactional operations.
- Response structure.
- Applicable business rules.

#### Findings and Engineering Decisions

| Observation | Evaluation |
|---|---|
| Authorization boundaries matched the specification | Verified and accepted |
| Vendor and product eligibility was rechecked at critical stages | Verified and accepted |
| Vendor eligibility locks also modified document versions | Confirmed as intentional concurrency protection |
| Action responses returned identifiers while detail responses populated related records | Accepted as consistent with the client reload workflow |
| Previously identified uppercase ObjectId issue | Confirmed as corrected through regression testing |

The trace was compared with the approved specification and business rules.

#### Engineering Outcome

No new specification deviations were identified in the traced workflow.

The activity provided a structured understanding of the relationships between API requests, authorization, service-layer logic, transactions, inventory updates and audit records.

**Evidence:** [Screenshot 1](docs/evidence/code0/03-po-trace-1.png) · [Screenshot 2](docs/evidence/code0/03-po-trace-2.png) · [Screenshot 3](docs/evidence/code0/03-po-trace-3.png) · [Screenshot 4](docs/evidence/code0/03-po-trace-4.png) · [Screenshot 5](docs/evidence/code0/03-po-trace-5.png) · [Screenshot 6](docs/evidence/code0/03-po-trace-6.png)

---

### Activity 04 — Test-Gap Analysis and Code-Quality Review

**Date:** 21 December 2026

**Development Stage:** Quality assurance

**Code0 Mode:** Test analysis and implementation review

#### Objective

Determine whether existing automated tests genuinely validated the approved business rules and identify implementation inconsistencies that could affect reliability or maintainability.

Code0 compared the implemented test suite against `TESTING_PLAN.md` and `BUSINESS_RULES.md`, using a helper agent for code review and subsequently rechecking its findings.

#### Findings and Corrective Actions

| ID | Priority | Code0 Finding | Corrective Action |
|---|---|---|---|
| H1 | High | PO-17 receipt test asserted only the machine clock | Replaced ineffective assertions with actual receipt and stock verification |
| H2 | High | Target statuses in the transition table were unused | Centralized target-status selection within the transition function |
| M1 | Medium | Oversized request returned an inconsistent HTTP status and error code | Aligned error handling with the approved API contract |
| M2 | Medium | Approval threshold message contained a hardcoded monetary value | Derived the message from the shared approval-threshold constant |
| M3 | Medium | Product archival audit event was not asserted | Added explicit audit-event verification |
| M4 | Medium | Stock overflow test did not demonstrate complete transaction rollback | Added assertions for stock, receipts, status and audit preservation |
| M5 | Medium | Status-change and audit logic existed in two paths | Deferred to avoid unnecessary behavioural risk |
| M6 | Medium | Pagination logic was duplicated | Addressed in Activity 05 |
| M7 | Medium | Counter initialization logic was duplicated | Addressed in Activity 05 |

#### Verification

The oversized-request defect was reproduced using regression test `CODE0-03` before the correction.

Additional verification confirmed:

- Receipt operations update the purchase order and inventory correctly.
- Transaction failures preserve stock, receipts, status and audit records.
- Product archival generates the expected audit event.
- Approval-threshold messages derive from the configured business rule.
- State transitions use the centralized transition definition.

Code0 also identified lower-priority maintainability and partial-coverage observations. These were evaluated and deferred where immediate changes offered limited benefit relative to implementation risk.

#### Engineering Outcome

- Six testing and implementation deficiencies corrected.
- Existing tests strengthened through meaningful behavioural assertions.
- API error handling made more consistent.
- Transaction rollback verification improved.
- Refactoring opportunities identified for subsequent implementation.

**Evidence:** [Screenshot 1](docs/evidence/code0/04-test-gaps-1.png) · [Screenshot 2](docs/evidence/code0/04-test-gaps-2.png) · [Screenshot 3](docs/evidence/code0/04-test-gaps-3.png) · [Screenshot 4](docs/evidence/code0/04-test-gaps-4.png) · [Screenshot 5](docs/evidence/code0/04-test-gaps-5.png)

---

### Activity 05 — Code0-Assisted Implementation and Refactoring

**Date:** 21 December 2026

**Development Stage:** Maintainability improvement

**Code0 Mode:** Code generation and direct implementation

**Branch:** `refactor/code0-dedup`

#### Objective

Translate Code0's earlier code-quality findings into actual implementation improvements while preserving existing application behaviour.

Unlike the previous analytical activities, this activity involved Code0 directly proposing and applying source-code modifications.

#### Implementation Workflow

1. The developer selected the duplication findings from Activity 04.
2. Code0 analysed the affected services and shared utilities.
3. Code0 proposed a targeted implementation diff.
4. The developer reviewed and approved the proposed changes.
5. Code0 applied the refactoring.
6. Code0 executed linting and automated tests.
7. A separate verification pass checked the resulting diff and regression suite.

#### Implemented Improvements

| Component | Before | After |
|---|---|---|
| Purchase Order Pagination | Service-specific pagination implementation | Shared `paginate()` utility |
| Product Pagination | Separate pagination implementation | Shared `paginate()` utility |
| Field Selection | Service-specific query handling | Reusable `select` option |
| Counter Initialization | Duplicated logic across services | Centralized `ensureCounter()` in `models/Counter.js` |

The refactoring preserved existing sorting, filtering, field selection and application behaviour.

Every affected pagination caller was checked to confirm that explicit sorting remained in place.

#### Engineering Outcome

- Two previously identified duplication findings resolved.
- Shared database operations centralized.
- Reusable utility functionality improved.
- Existing application behaviour preserved.
- Complete regression suite passed.

This activity demonstrates Code0's practical use as both a code-analysis tool and an implementation assistant.

**Evidence:** [Screenshot 1](docs/evidence/code0/05-dedup-refactor-1.png) · [Screenshot 2](docs/evidence/code0/05-dedup-refactor-2.png) · [Screenshot 3](docs/evidence/code0/05-dedup-refactor-3.png) · [Screenshot 4](docs/evidence/code0/05-dedup-refactor-4.png) · [Screenshot 5](docs/evidence/code0/05-dedup-refactor-5.png) · [Screenshot 6](docs/evidence/code0/05-dedup-refactor-6.png) · [Screenshot 7](docs/evidence/code0/05-dedup-refactor-7.png) · [Screenshot 8](docs/evidence/code0/05-dedup-refactor-8.jpg)

**Execution transcript:** [Code0 Refactoring and Verification](docs/evidence/code0/05-dedup-refactor-apply.md)

## 6. Measurable Engineering Impact

| Metric | Outcome |
|---|---:|
| Completed Code0 activities | 5 |
| Architectural review items documented | 28 |
| Explicit planning corrections | 3 |
| Transaction and business logic defects corrected | 2 |
| Testing and implementation deficiencies corrected | 6 |
| Targeted regression tests introduced | 3 |
| Complete business workflows traced | 1 |
| Areas of duplicated logic consolidated | 2 |
| Passing server tests | 138 |
| Passing client tests | 27 |
| Total passing automated tests | 165 |

These outcomes reflect documented improvements resulting from the engineering workflow rather than estimated productivity or code-generation percentages.

## 7. AI-Assisted Verification and Accountability

AI-generated findings were not treated as automatically correct.

The verification methodology involved:

- Comparing findings against the approved specification.
- Inspecting the cited implementation.
- Reproducing confirmed defects where practical.
- Reviewing proposed corrective changes.
- Strengthening behavioural test assertions.
- Running regression tests.
- Validating build and formatting requirements.
- Maintaining CI-validated pull requests.

### Final Verification Results

| Verification | Result |
|---|---|
| Server automated tests | 138 passed |
| Client automated tests | 27 passed |
| Total automated tests | **165 passed** |
| ESLint | Passed |
| Prettier | Passed |
| Production build | Passed |

Code0 executed linting and tests following its refactoring activity. A separate AI-assisted verification pass subsequently reran the complete suite, formatting checks and build, and reviewed the applied diff.

### Verification Ownership

| Activity | Developer Responsibility | Verification Method |
|---|---|---|
| Architecture Review | Initiated review and finalized design decisions | Planning-document comparison and subsequent implementation checks |
| Transaction Review | Initiated analysis and approved corrections | Source inspection and failing-first regression tests |
| Function Tracing | Directed workflow analysis | Specification and implementation comparison |
| Quality Review | Evaluated findings and improvement priorities | Strengthened assertions and regression verification |
| Refactoring | Reviewed and approved proposed changes | Code0 checks and separate AI-assisted verification |

Human review, Code0 execution and supporting AI-assisted verification are distinguished throughout this record.

## 8. Development Lifecycle and Supporting Tools

VendorFlow followed a structured 15-phase development process.

| Development Stage | Developer Direction | Engineering Outcome |
|---|---|---|
| Planning | Defined requirements, finalized 23 design decisions and initiated Code0 review | Approved architecture and business rules |
| Foundation | Reviewed initial implementation and requested readiness improvements | Application foundation, CI and health endpoints |
| Database Design | Directed schema requirements and strengthened seed safeguards | Six database models and insert-only seed infrastructure |
| Core Implementation | Authorized phased execution under approved requirements | Authentication, procurement, inventory and audit workflows |
| Frontend | Established usability and workflow requirements | Responsive application interface and dashboard |
| Testing and Security | Established verification and acceptance requirements | Regression tests, security checks and CI validation |
| Code0 Review | Initiated targeted engineering analyses and approved corrections | Improved correctness and test effectiveness |
| Refactoring | Approved Code0-generated implementation changes | Reduced duplication and improved maintainability |
| Documentation | Established submission and technical documentation requirements | README, API specification and engineering documentation |

### Supporting Toolchain

| Tool | Purpose |
|---|---|
| **Code0** | Architecture validation, debugging, code exploration, test-gap analysis and direct refactoring |
| Claude Code | Implementation assistance, automated development execution and supporting verification |
| GitHub Actions | Continuous integration and automated quality checks |
| Vitest and Supertest | Automated behavioural and integration testing |
| ESLint and Prettier | Code-quality and formatting verification |

Claude Code generated most of the initial implementation and automated tests under the approved project requirements. Phases 3–14 were executed through a developer-authorized autonomous workflow with feature branches, pull requests and CI requirements.

Code0 subsequently provided additional analysis, defect identification, workflow validation and direct implementation improvements.

This division of responsibilities allowed AI-assisted implementation to be complemented by targeted engineering review and verification.

## 9. Engineering Judgment and Deferred Improvements

Not every AI-generated recommendation required immediate implementation.

The development process prioritized correctness, security, business-rule compliance and maintainability while avoiding unnecessary changes that could introduce regression risk.

| Recommendation | Decision | Rationale |
|---|---|---|
| Consolidate duplicated pagination | Implemented | Clear maintainability improvement |
| Consolidate counter initialization | Implemented | Centralizes shared database behaviour |
| Merge separate status-change paths | Deferred | Requires broader workflow refactoring |
| Standardize minor naming differences | Deferred | Limited immediate engineering benefit |
| Expand lower-priority partial test coverage | Documented | Future quality improvement opportunity |
| Standardize minor service-level error construction | Deferred | No confirmed behavioural defect |

This approach ensured that AI-generated recommendations were evaluated according to their practical engineering value rather than accepted indiscriminately.

## 10. Code0 Prompts and Reproducibility

The following prompts were used during the documented Code0 activities.

### Activity 01 — Architecture Review

The complete original prompt is preserved in the [architecture review evidence](docs/evidence/code0/01-planning-review-1.png).

The review covered architecture, database relationships, authentication, purchase order transitions, transaction boundaries, missing requirements, security, integrity and maintainability.

### Activity 02 — Transaction and Purchase Order Analysis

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

### Activity 03 — End-to-End Function Tracing

```text
Trace one purchase order through VendorFlow from the HTTP request to MongoDB and back:
create -> submit -> approve -> order -> receive (partial) -> receive (rest).
For each step name the route, middleware, validator, controller, service function, the MongoDB
documents written (PurchaseOrder, Product, ActivityLog, Counter) and the response shape.
Point out any step where the code differs from SPECIFICATION.md or BUSINESS_RULES.md.
```

### Activity 04 — Test-Gap and Code-Quality Analysis

```text
Compare server/tests/ with TESTING_PLAN.md. Report planned test IDs that have no test, tests
whose assertions are weaker than the plan states, and business rules in BUSINESS_RULES.md that no
test exercises. Then review the server code for duplication, dead code, inconsistent error codes
or naming, and functions that mix HTTP concerns into services. Rank findings by impact.
```

### Activity 05 — Code0-Assisted Refactoring

```text
Refactor VendorFlow to remove the duplication you found in your last review, without changing behaviour: (1) make the purchase-order list and `findPage` in product.service.js use the shared `paginate()`, adding select/map options if needed; (2) move `ensureCounter` into one shared helper used in both places. Keep every existing test passing. Show me the diff before applying it.
```

Following developer approval:

```text
Yes, apply it, then run npm run lint and npm test.
```

## 11. Evidence and Engineering Traceability

| Evidence Category | Location |
|---|---|
| Code0 screenshots and transcripts | [docs/evidence/code0/](docs/evidence/code0/) |
| Architecture decisions and review findings | [SPECIFICATION.md](SPECIFICATION.md) |
| Approved business rules | [BUSINESS_RULES.md](BUSINESS_RULES.md) |
| Testing requirements | [TESTING_PLAN.md](TESTING_PLAN.md) |
| Implementation roadmap | [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) |
| Regression tests | [server/tests/integration/regression-gaps.test.js](server/tests/integration/regression-gaps.test.js) |
| Technical interview guide | [docs/PROJECT_INTERVIEW_GUIDE.md](docs/PROJECT_INTERVIEW_GUIDE.md) |

The repository's commit history, pull requests, automated tests and Code0 evidence provide additional traceability for the documented engineering activities.

## 12. Conclusion

VendorFlow demonstrates a practical application of AI-assisted software engineering in which AI tools contribute beyond initial code generation.

Code0 was used to:

- Validate architectural decisions before implementation.
- Identify genuine defects in critical business workflows.
- Analyse execution paths across application layers.
- Improve automated test effectiveness.
- Evaluate implementation quality.
- Generate and apply targeted production-code refactoring.

The developer directed these activities, evaluated engineering recommendations and retained responsibility for the project's technical direction.

The resulting workflow combines developer ownership, structured AI assistance, evidence-based debugging, regression verification and continuous integration to deliver a maintainable full-stack application.
