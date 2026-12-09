# Testing

| Level | Tool | Location | Command |
|---|---|---|---|
| Unit | Vitest | `tests/unit` | `npm run test:unit` |
| Integration | Vitest + mongodb-memory-server (replica set) | `tests/integration` | `npm run test:integration` |
| API HTTP | Vitest + supertest against the real NestJS app + in-memory MongoDB | `tests/api` | `npm run test:api` |
| BDD | Cucumber (Gherkin) + mongodb-memory-server | `features/` | `npm run bdd` |
| End-to-end | Playwright (Chromium) + axe against an isolated stack (API :4100, web :3100, in-memory MongoDB) | `tests/e2e` | `npm run test:e2e` |
| Static | TypeScript strict, ESLint (0 warnings allowed) | all | `npm run typecheck`, `npm run lint` |

The first run of `mongodb-memory-server` downloads a MongoDB binary (cached afterwards).
`npx playwright install chromium` is needed once before E2E.

## What is covered

- **Key rule (TDD)**: every allowed/disallowed status transition; deadline at 23:59:59 vs 00:00 in Cairo time, including DST; duplicate applications, including 5 concurrent submissions.
- **Security**: claim validation (issuer, audience, expiry, subject, email), unverified emails on allowlists, refused automatic account linking, suspended users and stale sessions, role escalation through the profile form, IDOR for recruiters, students and Career Offices, owner-only operations, unsafe CV links, hostile search input, non-image uploads, and draft media never public.
- **Workflow**: create → review (incl. concurrent double decision) → discover → apply → shortlist → interview → offer, with audit entries.
- **Over HTTP (v0.3)**: the error envelope and status codes (401/403/404/409/400), CSRF header and foreign `Origin` refused, stale `sessionVersion` and tampered cookies dropped, suspended users signed out, test sign-in absent in production, forged Google callbacks rejected, CSV formula injection neutralised, draft media hidden until published.
- **Experience (v0.3)**: dark mode applies and persists, ⌘K navigates, saved internships, and an axe scan (WCAG 2 A/AA) with no serious or critical violations on public and student pages in both themes.

## Gherkin scenarios (`features/`)

| Feature | Scenarios |
|---|---|
| `application_deadline.feature` (IJB-21) | last minute accepted · after the deadline rejected |
| `duplicate_application.feature` (IJB-20) | second application rejected, exactly one record |
| `status_transitions.feature` (IJB-24/25) | Scenario Outline with 9 examples (5 allowed, 4 refused) |
| `posting_approval.feature` (IJB-8/11/15) | pending hidden · approval publishes · rejection needs a reason · rejection informs the recruiter |
| `access_control.feature` (IJB-5/23) | cross-company applicants refused · unverified allowlisted email stays a student · verified one becomes a recruiter |

## End-to-end journey (`tests/e2e/journey.spec.ts`)

1. Student signs in (and cannot open recruiter or owner pages)
2. Recruiter creates an internship (server validation shown first) → Pending, hidden from students
3. Career Office approves it
4. Student finds it by search
5. Student applies with a CV link (an unsafe link is refused first)
6. A duplicate submission from a second tab is refused by the server
7. Recruiter views the applicant and CV link
8–10. Recruiter moves the application to Shortlisted → Interview (with a note) → Offer
- The student sees every transition and the note; the Owner sees the audit trail.

E2E sign-in uses the development-only test provider because Google sign-in cannot be automated. Roles still come from
the same server-side rules (the E2E server seeds only the owner email, one office admin email and one company recruiter email).

## Coverage threshold

`vitest.config.ts` enforces **80% statements and 80% lines** over `shared/src` + `api/src`, so `npm run test:coverage`
(and the CI job that runs it) fails below that. Only `api/src/main.ts` is excluded: it is the process bootstrap (load the
environment, connect, listen) with no logic of its own, and the E2E stack runs it.

## Latest recorded results

Run on **9 December 2026** at commit `4f812cc` (branch `final-evaluation-fixes`; Linux, Node 24.18):

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ exit 0 |
| `npm run lint` | ✅ exit 0, 0 warnings |
| `npm run test:coverage` | ✅ 28 files, **501 tests passed** (162 unit + 236 integration + 103 API HTTP) |
| Coverage (`shared/src` + `api/src`) | statements **96.42%** · branches **90.03%** · functions **97.84%** · lines **96.99%**: the 80% threshold is met |
| `npm run bdd` | ✅ **27 scenarios / 148 steps passed** |
| `npm run build` | ✅ API bundle, web and changelog production builds succeeded |

E2E (Playwright) was not re-run for this entry; the latest E2E result is the one below.

What the new tests add: owner-only refusals for every other role across companies, career offices, users, analytics and
the journey CMS; validation, not-found and conflict paths; slug rules including Arabic names and concurrent creates;
email authorization and revocation; suspension ending sessions; audit entries; image upload validation and EXIF
stripping; safe storage keys on disk and against a local fake S3; custom SRV resolution against a local DNS server; and
HTTP tests for the owner, journey, auth, review and recruiter routes (status codes, error envelopes, CSV/ZIP downloads,
drafts never public). No domain logic is mocked.

### Earlier result (9 December 2026, before the coverage work)

Run locally on **9 December 2026** (commit `9034eff` plus the Development Journey story; Windows 11, Node 24):

| Check | Result |
|---|---|
| `npx vitest run` | ✅ 15 files, **198 tests passed** (112 unit + 67 integration + 19 API HTTP) |
| Coverage (`shared/src` + `api/src`) | statements 61.04% · branches 57.61% · functions 55.26% · lines 64.89% — below the 80% target from the brief |
| `npm run bdd` | ✅ **27 scenarios / 148 steps passed** (after PRs #5 and #6 added the CV link and second-internship scenarios) |
| `npm run test:e2e` | ✅ **24 / 24 passed**: the 10-step hiring journey, 8 experience and accessibility checks, and 6 Development Journey checks (every act renders with the chapters from the API; the deadline, CV link and slug demos run the real shared functions; the guide toggles; axe in light and dark) |
| `npm run typecheck`, `npm run lint` | ✅ exit 0 |

On this machine VS Code's port forwarding held port 3100 after one run, which made Playwright wait for a server that never answered;
the suite was run with `E2E_PORT=3200 E2E_JOURNEY_PORT=3201 E2E_API_PORT=4200`.

### Earlier result (7 December 2026)

Run locally on **7 December 2026** after the v0.3.0 split (Windows 11, Node 24.16):

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ exit 0 (shared, tests, API, web, changelog) |
| `npm run lint` | ✅ exit 0, 0 errors, 0 warnings (including the frontend import boundary rule) |
| `npx vitest run` | ✅ 14 files, **189 tests passed** (103 unit + 67 integration + 19 API HTTP) |
| Coverage (`shared/src` + `api/src`) | statements 61.0% · branches 57.5% · functions 55.3% · lines 64.9% (the scope now includes the HTTP layer and bootstrap code, so it is not comparable with the v0.2.0 figure below) |
| `npm run bdd` | ✅ **19 scenarios / 93 steps passed** |
| `npm run test:e2e` | ✅ **17 / 17 passed** (10-step journey through the API + 7 experience/accessibility checks, 1.7 min) |
| `npm run build` | ✅ API bundle, web and changelog production builds succeeded |
| Production hardening | the bundled API exits on start with "Test sign-in must never be enabled in production." when `ENABLE_TEST_AUTH=true` and `NODE_ENV=production` |
| `npm audit` | 0 vulnerabilities |

Not yet executed: the GitHub Actions workflow (the repository has not been pushed), the Docker image builds (Docker is
not installed on the development machine; CI builds them), and a complete real Google sign-in (the redirect to Google's
account picker with the correct redirect URI, PKCE, state and nonce was verified; finishing it needs a person).

### Previous result (v0.2.0, tag `v0.2.0-monolith`)

| Check | Result |
|---|---|
| Vitest | 10 files, 146 tests (87 unit + 59 integration); coverage of core + services: statements 64.29% · branches 62.29% · functions 65.38% · lines 69.58% |
| BDD | 19 scenarios / 93 steps |
| Playwright | 10 / 10 |
