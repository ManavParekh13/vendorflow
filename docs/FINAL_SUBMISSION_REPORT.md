# Final submission report

Updated 2026-12-21 after PR #17. It replaces the version written on 2026-12-18 at the end of
Phase 14.

**Status: ready to submit.** Every item the assessment asks for is on `main`. The open items in
section 5 are optional.

Every result below comes from a command run in a Claude Code session or from GitHub records.
Anything not observed is marked **unverified**.

## 1. What is on `main`

| Area              | State                                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| API               | 36 endpoints (Express 5, Mongoose 9, Zod strict validation), described in `server/src/docs/openapi.yaml`                                         |
| Business rules    | BR-01 to BR-18 in services; one PO transition table that now also supplies each target status; integer-paise money with BigInt                   |
| Data integrity    | Every major mutation and its audit log in one transaction; eligibility lock; versioned draft edits; idempotent receiving                         |
| Client            | React 19 + Vite: dashboard, purchase orders, approvals, receiving, vendors, products, inventory, users, activity; role-aware UI                  |
| Security          | JWT HS256 with a 2 h expiry, RBAC on the server, rate limits, Helmet, CSP and headers in `client/vercel.json`, audit in `docs/SECURITY_AUDIT.md` |
| CI                | GitHub Actions: lint, Prettier check, tests, build (`.github/workflows/ci.yml`)                                                                  |
| Deployment config | `render.yaml` (API), `client/vercel.json` (client), steps and smoke test in `docs/deployment.md`. Not deployed (see section 4)                   |
| Docs              | README with six screenshots and a Code0 section, MIT `LICENSE`, architecture, deployment, seed, security audit, interview guide                  |
| Code0             | Four activities recorded in `AI_DEVELOPMENT.md`, with screenshots for activities 2–4 in `docs/evidence/code0/`                                   |

## 2. Work since the 2026-12-18 report

| PR  | What changed                                                                                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #15 | Screenshots, MIT license, README placeholders filled. A local browser run found the Vendor column empty on the PO and approvals lists (the client read `vendorId.name`; the API sends `vendor`). Fixed                                |
| #16 | Code0 activities 2 and 3. Fixed: uppercase object ids caused a 500 (ids now normalized in the shared validator; CODE0-01/02 failed first); the IST year was read twice when creating a PO (race at year change)                       |
| #17 | Code0 activity 4. Fixed: hollow PO-17 receive test; unused `to` values in the transition table; 413 returned with `VALIDATION_ERROR` (now 400 per §8; CODE0-03 failed first); hand-typed ₹50,000 message; two weak tests strengthened |

## 3. Verification observed

| Check                    | Result                                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| `npm run lint`           | pass                                                                                            |
| `npx prettier --check .` | pass                                                                                            |
| `npm test`               | server 138/138 (15 files), client 27/27 (4 files)                                               |
| `npm run build`          | pass                                                                                            |
| CI on PRs #15–#17        | pass before each merge                                                                          |
| Pull requests            | #1–#17 merged after green CI; no force-push; branches kept; `delete_branch_on_merge` is false   |
| Browser run (2026-12-21) | Local run on an in-memory replica set with the demo seed and 11 POs; officer and approver views |
| `npm audit`              | 0 vulnerabilities (Phase 11; not rerun since)                                                   |

**Unverified:** a live deployment; an OpenAPI lint (`npx @redocly/cli lint`); the year-change fix
in #16 has no automated test, because it needs the clock to cross midnight between two calls.

## 4. Decisions taken for submission

- **No public deployment.** The assessment asks for screenshots or a short demonstration, which
  the README provides. The Render and Vercel configuration is ready in `docs/deployment.md`.
- **Code0 duplication findings deferred.** Pagination written twice, `ensureCounter` copied, and two
  status-change paths change no behaviour. A refactor this late adds risk, so they are listed
  under Future improvements in the README.

## 5. Final checklist

- [x] All phases and follow-ups merged through PRs with green CI
- [x] Lint, format, tests and build pass on `main`
- [x] No secrets, env files, CLAUDE.md or PDFs in history (scanned 2026-12-18; later PRs reviewed by diff)
- [x] README: description, features, stack, architecture, setup, run, screenshots, Code0, license
- [x] Code0 activities 2–4 performed by the developer and recorded with evidence
- [ ] Code0 activity 1 screenshots copied to `docs/evidence/code0/` (developer; optional)
- [ ] Public deployment (not required; skipped)
- [ ] OpenAPI lint (optional)
- [ ] Rehearse `docs/PROJECT_INTERVIEW_GUIDE.md` section 9 (developer)
- [ ] Submission to Frigga (developer only; Claude Code will not submit)
