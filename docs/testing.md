# Testing

| Level | Tool | Location | Command |
|---|---|---|---|
| Unit | Vitest | `tests/unit` | `npm run test:unit` |
| Integration | Vitest + mongodb-memory-server (replica set) | `tests/integration` | `npm run test:integration` |
| BDD | Cucumber (Gherkin) + mongodb-memory-server | `features/` | `npm run bdd` |
| End-to-end | Playwright (Chromium) against an isolated stack on :3100 | `tests/e2e` | `npm run test:e2e` |
| Static | TypeScript strict, ESLint (0 warnings allowed) | all | `npm run typecheck`, `npm run lint` |

The first run of `mongodb-memory-server` downloads a MongoDB binary (cached afterwards).
`npx playwright install chromium` is needed once before E2E.

## What is covered

- **Key rule (TDD)**: every allowed/disallowed status transition; deadline at 23:59:59 vs 00:00 in Cairo time, including DST; duplicate applications, including 5 concurrent submissions.
- **Security**: claim validation (issuer, audience, expiry, subject, email), unverified emails on allowlists, refused automatic account linking, suspended users and stale sessions, role escalation through the profile form, IDOR for recruiters, students and Career Offices, owner-only operations, unsafe CV links, hostile search input, non-image uploads, and draft media never public.
- **Workflow**: create → review (incl. concurrent double decision) → discover → apply → shortlist → interview → offer, with audit entries.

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

## Latest recorded results

Run locally on **7 December 2026** (Windows 11, Node 24.16), all commands executed in this order:

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ exit 0 (packages, tests, web, changelog) |
| `npm run lint` | ✅ exit 0, 0 errors, 0 warnings |
| `npm run test:coverage` | ✅ 10 files, **146 tests passed** (87 unit + 59 integration) |
| Coverage (core + services) | statements 64.29% · branches 62.29% · functions 65.38% · lines 69.58% |
| `npm run bdd` | ✅ **19 scenarios / 93 steps passed** |
| `npx playwright test` | ✅ **10 / 10 passed** (1.1 min) |
| `npm run build` (both apps) | ✅ succeeded |
| Production hardening check | `ENABLE_TEST_AUTH=true` with `NODE_ENV=production` → server refuses (500, "Test sign-in must never be enabled in production."); with it off, no test form is rendered, and POSTing to the test callback redirects to `?error=Configuration` without a session cookie |

Not yet executed: the GitHub Actions workflow (the repository has not been pushed), Docker image builds (Docker is not
installed on the development machine), and a real Google sign-in (needs the OAuth client from the setup guide).
