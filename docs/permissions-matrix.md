# Permissions matrix

Source of truth: `shared/src/permissions.ts` (role → capability) plus the **scope checks** in each service.
Both layers run in the API for every request, after three HTTP guards (session reload, CSRF header + Origin,
`@Roles`); the frontends only hide what the API would refuse anyway.

| Capability | Owner | Career Office | Recruiter | Student | Anonymous | Scope enforced by the service |
|---|:-:|:-:|:-:|:-:|:-:|---|
| Browse approved internships / details | ✓ | ✓ | ✓ | ✓ | ✓ | approved + active company only |
| Create internship | | | ✓ | | | own `companyId`, company must be active, status forced to PENDING |
| Edit / close own internship | | | ✓ | | | `companyId` match, else 404 |
| Review pending postings (approve / reject) | ✓ (all offices) | ✓ | | | | Career Office: own `careerOfficeId` only, office must be active |
| View all internships | ✓ | | | | | |
| Apply with CV link | | | | ✓ | | approved, open, before the deadline, one per student |
| View own applications | | | | ✓ | | `studentId` match, else 404 |
| View company applicants | | | ✓ | | | `companyId` match; student email hidden |
| Update application status | | | ✓ | | | `companyId` match; state machine; atomic |
| View all applications | ✓ | | | | | |
| Manage companies, emails, status | ✓ | | | | | |
| Manage career offices, admins, status | ✓ | | | | | |
| Manage users (role, suspend) | ✓ | | | | | not self; keep ≥ 1 active Owner; Owners cannot be suspended |
| Audit log, analytics, settings | ✓ | | | | | |
| Changelog CMS, team members | ✓ | | | | | |
| Edit own profile (name, headline, default CV) | ✓ | ✓ | ✓ | ✓ | | strict schema: role/email/company fields are rejected |
| Save / unsave internships (v0.3) | | | | ✓ | | own `studentId`; only approved postings of active companies |
| Activity feed (v0.3) | ✓ (audit) | ✓ (own office) | ✓ (own company) | ✓ (own applications) | | scoped per role like the rest of the data |
| CSV export (v0.3) | ✓ users, applications | | ✓ own applicants | | | same scope as the list it exports; formula injection neutralised |

## How roles are obtained

| Role | Granted by | Revoked by |
|---|---|---|
| Owner | `INITIAL_OWNER_EMAIL` on a verified sign-in, `npm run bootstrap:owner`, or another Owner | another Owner (the last active Owner cannot be removed) |
| Recruiter | verified email on an **active** company's allowlist, or an Owner grant | removing the email, suspending the company (sessions end), or an Owner change |
| Career Office | verified email on an **active** office's admin list, or an Owner grant | removing the email, deactivating the office, or an Owner change |
| Student | default for every other sign-in (subject to the student access policy) | suspension |

Never: choosing a role at registration, an email domain (e.g. `@ecu.edu.eg`), or any client-sent field.

## IDOR protection

Every resource lookup includes the actor's scope in the query itself (`{ _id, companyId }`, `{ _id, studentId }`,
`{ _id, careerOfficeId }`). A resource outside the scope is indistinguishable from a missing one (HTTP 404 / "not found").
This is covered by `tests/integration/*`, `tests/api/http.test.ts` (over HTTP) and `features/access_control.feature`.
