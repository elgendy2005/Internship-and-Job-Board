# Implementation plan and story traceability

## User stories → implementation → tests

| Story | SP | Implementation | Tests |
|---|---:|---|---|
| IJB-5 Registration & Login | 5 | `web/src/auth.ts`, `services/auth.ts`, `core/identity.ts`, `/login`, role layouts | unit `identity.test.ts`; integration `auth.test.ts`; BDD `access_control.feature`; E2E steps 1, 2, 3 and the owner check |
| IJB-6 Create Internship Posting | 5 | `services/internships.ts#createInternship`, `features/internships/internship-form.tsx`, `/recruiter/internships/new` | unit `schemas.test.ts`; integration `internships.test.ts`; E2E step 2 |
| IJB-7 Requirements & Deadline | 3 | `core/deadline.ts`, `makeInternshipSchema` | unit `deadline.test.ts`, `schemas.test.ts`; integration |
| IJB-11 Review Pending Postings | 3 | `listPendingInternships`, `/career-office/pending`, `/career-office/review/[id]`, `/owner/review` | integration; BDD `posting_approval.feature`; E2E step 3 |
| IJB-15 Approve or Reject | 5 | `reviewInternship` (atomic), `features/review/review-panel.tsx` | unit; integration (double decision race); BDD; E2E step 3 |
| IJB-8 View Approved Internships | 3 | `searchInternships`, `/internships` | integration; BDD; E2E step 4 |
| IJB-9 Search & Filter | 5 | text index, filters, sort, pagination in `searchInternships` | unit `schemas.test.ts`; integration |
| IJB-10 Internship Details | 2 | `getPublicInternship`, `/internships/[id]` | integration (non-approved → 404); E2E step 4 |
| IJB-19 Apply with CV link | 5 | `applyToInternship`, `features/applications/apply-form.tsx` | unit `url-safety.test.ts`; integration; E2E step 5 |
| IJB-20 Prevent Duplicates | 3 | unique index `one_application_per_student` | integration (5 concurrent); BDD `duplicate_application.feature`; E2E step 6 |
| IJB-21 Enforce Deadline | 3 | `isApplicationWindowOpen` on the server with an injected clock | unit; integration; BDD `application_deadline.feature` |
| IJB-22 Track My Applications | 5 | `listMyApplications`, `/student/applications`, timeline | integration; E2E check after step 10 |
| IJB-23 Recruiter Views Applicants | 3 | `listCompanyApplications`, `/recruiter/applicants` | integration (IDOR); BDD; E2E step 7 |
| IJB-24 Update Status | 5 | `updateApplicationStatus`, `features/applications/status-panel.tsx` | integration; BDD; E2E steps 8–10 |
| IJB-25 Validate Transitions | 5 | `core/application-status.ts` | unit (all pairs); integration; BDD Scenario Outline |

Additional scope required by the platform brief (not in the original backlog; the Product Owner should add it to Jira):
Owner dashboard, company and Career Office management, audit log, settings, and the changelog CMS with the
Development Journey site.

## Phases and checklist

- [x] Phase 1: Inspect the existing repository (Sprint 0 walking skeleton, backlog, forecast, brief)
- [x] Phase 2: Plan (this document, architecture, schema, permissions, business rules)
- [x] Phase 3: Foundation (monorepo, Mongoose models, Google OAuth via Auth.js, roles, owner bootstrap)
- [x] Phase 4: All five epics / 15 stories, with unit and integration tests
- [x] Phase 5: Owner dashboard and the separate Development Journey site (CMS, screenshots, downloads)
- [x] Phase 6: Tests: unit, integration, BDD, E2E (see [testing.md](testing.md) for the recorded results)
- [x] Phase 7: Polish (responsive layouts, empty/loading/error states, accessibility basics)
- [x] Phase 8: Delivery (README, `.env.example`, Docker, CI, docs)
- [x] Phase 9 (v0.3.0): keep v0.2.0 as tag `v0.2.0-monolith`; split the repo into `api/` (NestJS), `web/` and
      `changelog/` (frontend-only Next.js) and `shared/`; move Google OAuth and sessions into the API; redesign the UI
      (light/dark, ⌘K, charts); add saved internships, activity feeds and CSV exports; API HTTP, axe and experience tests

## Open items (team actions)

- [x] Create the Google OAuth client and fill `.env` ([auth-google-setup.md](auth-google-setup.md)).
- [ ] Test a real Google sign-in end to end (the redirect to Google's account picker has been verified; completing it needs a person).
- [ ] Push to the team GitHub repository and confirm the CI run is green.
- [ ] Build and run the Docker images once on a machine with Docker.
- [ ] Sprint reviews: the PO accepts each story in Jira; set changelog entries to **verified** afterwards.
- [ ] Record verified contributors per chapter in Owner → Changelog (evidence: commits, PRs, Jira).
- [ ] Collect feedback from at least 3 real users in `docs/project/feedback.md`; record the PO/SM rotation (Owner → Team).
- [ ] Extract the remaining page copy into `messages/en.json` before adding Arabic.
- [ ] Tag `v1.0` after the final sprint review; mark the "final release" chapter completed.
