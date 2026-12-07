# Business rules

Each rule lives in one place in code and has tests. The server is always the authority.

| # | Rule | Story | Code | Tests |
|---|---|---|---|---|
| R1 | A new posting always starts as `PENDING`, whatever the client sends | IJB-6 | `services/internships.ts#createInternship` | integration: internships |
| R2 | All required posting fields are validated (lengths, enums, 1–20 skills, 1–500 positions, 1–104 weeks, safe links) | IJB-6/7 | `core/schemas.ts#internshipBaseSchema` | unit: schemas |
| R3 | A posting deadline must be a real date **after today** in the platform timezone | IJB-7 | `core/deadline.ts#postingDeadlineError` | unit: deadline, schemas |
| R4 | Only the Career Office of the posting's office (or the Owner) can decide it; only `PENDING` can be decided, exactly once | IJB-11/15 | `services/internships.ts#reviewInternship` (atomic) | integration, BDD |
| R5 | A rejection needs a reason (≥ 10 characters) that the recruiter can see | IJB-15 | `core/schemas.ts#reviewDecisionSchema` | unit, BDD |
| R6 | Editing an approved or rejected posting sends it back to `PENDING`; history is kept | IJB-6/15 | `updateInternship` | integration |
| R7 | Students see only `APPROVED` postings of `ACTIVE` companies; others return "not found" | IJB-8/10 | `searchInternships`, `getPublicInternship` | integration, BDD |
| R8 | Past-deadline or closed postings show as "Closed" and accept no applications | IJB-8/21 | `InternshipView.acceptingApplications` | integration |
| R9 | An application needs a safe `https` CV link (no credentials, no localhost or private IPs, ≤ 2048 chars) | IJB-19 | `core/url-safety.ts` | unit, integration, E2E |
| R10 | One application per student per internship, enforced by a unique index; message "You have already applied to this internship." | IJB-20 | unique `{studentId, internshipId}` | integration (incl. concurrent), BDD, E2E |
| R11 | Applications are accepted until 23:59:59.999 of the deadline day in `PLATFORM_TIMEZONE`; message "Applications for this internship are closed." | IJB-21 | `core/deadline.ts#isApplicationWindowOpen` | unit, integration, BDD |
| R12 | Status flow `APPLIED→SHORTLISTED→INTERVIEW→OFFER`; `REJECTED` from any non-final state; `OFFER`/`REJECTED` final | IJB-25 | `core/application-status.ts` | unit, integration, BDD outline |
| R13 | Status updates are atomic compare-and-set on the current status, and each change is recorded in history | IJB-24 | `updateApplicationStatus` | integration (race) |
| R14 | Recruiters only see and change applications of their own company; students only their own | IJB-22/23/24 | scoped queries | integration, BDD |
| R15 | Roles are never self-selected; privileged grants need a verified email or an Owner grant | IJB-5 | `core/identity.ts#resolveRole`, `services/auth.ts` | unit, integration, BDD |
| R16 | Accounts are never linked automatically by email | IJB-5 | `signInWithIdentity` | integration |
| R17 | A university domain is a badge only | IJB-5 | `universityForEmail` | unit, integration |
| R18 | Sensitive actions are written to the audit log | all | `services/audit.ts` | integration, E2E |
| R19 | Only published changelog images can be viewed or downloaded publicly | changelog | `isPublishedImageKey`, download routes | integration |

## Timezone

`PLATFORM_TIMEZONE` (default `Africa/Cairo`) is used for "today", deadlines and analytics buckets. The conversion is
DST-safe (two-pass offset) and unit-tested for both UTC+2 (winter) and UTC+3 (summer).
