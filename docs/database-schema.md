# Database schema (MongoDB, Mongoose)

All models live in `api/src/database/models`. Every collection has timestamps unless noted. Large binaries
(screenshots) are **never** stored in MongoDB; only their storage keys and metadata are.

## users

| Field | Type | Notes |
|---|---|---|
| email | string, lowercase | **unique** |
| emailVerified | boolean | from Google `email_verified` at last sign-in |
| name, image | string | |
| role | `OWNER \| CAREER_OFFICE \| RECRUITER \| STUDENT` | default STUDENT |
| roleSource | `DEFAULT \| BOOTSTRAP \| EMAIL_AUTHORIZATION \| ADMIN_GRANT` | what sign-in may change |
| companyId | ObjectId → companies | required iff RECRUITER |
| careerOfficeId | ObjectId → careeroffices | required iff CAREER_OFFICE |
| status | `ACTIVE \| SUSPENDED` | |
| university | string \| null | badge for verified university domains |
| sessionVersion | number | bump to revoke all sessions |
| lastLoginAt, defaultCvUrl, headline, suspendedReason | | |

Indexes: `email` unique · `{role, createdAt}` · `companyId` · `careerOfficeId` · `createdAt`.

## accounts

`userId`, `provider` (`google` \| `test-login`), `providerAccountId` (Google `sub`), `emailAtLink`, `hostedDomain`.
Index: **`{provider, providerAccountId}` unique** · `userId`.

## companies

name, slug (**unique**), description, website, logoUrl, industry, contactEmail, contactPhone, `status` (`ACTIVE|INACTIVE`),
`authorizedEmails[] { email, addedBy, addedAt }`, createdBy.
Indexes: `slug` unique · **`authorizedEmails.email` unique (sparse, multikey)**, one company per email · `{status, name}`.

## careeroffices

name, university, description, contactEmail, `status`, `adminEmails[] { email, addedBy, addedAt }`, createdBy.
Indexes: **`adminEmails.email` unique (sparse)** · `{status, name}`.

## internships

| Field | Notes |
|---|---|
| companyId, createdBy, careerOfficeId | references |
| title, description, location, workArrangement, type | validated lengths and enums |
| skills[], skillsNormalized[] | lower-case copy for case-insensitive filtering |
| qualifications[], requirements, durationWeeks, positions | |
| deadlineDate (YYYY-MM-DD), deadlineAt (Date) | `deadlineAt` = end of the day in `PLATFORM_TIMEZONE` |
| compensation { amount, currency, period } \| null, links[] | optional |
| status `PENDING \| APPROVED \| REJECTED`, rejectionReason, reviewedBy, reviewedAt | |
| reviewHistory[] { decision, reason, actorId, actorRole, at } | SUBMITTED / APPROVED / REJECTED / RESUBMITTED |
| isOpen, applicationCount | |

Indexes: `{companyId, createdAt}` · `{status, createdAt}` · `{status, careerOfficeId, createdAt}` (review queue, oldest first) ·
`deadlineAt` · `createdAt` · `skillsNormalized` · text index `title(10) skills(5) location(2) description(1)`.

## applications

studentId, internshipId, companyId (denormalised for recruiter scoping), cvUrl, `status`
(`APPLIED|SHORTLISTED|INTERVIEW|OFFER|REJECTED`), appliedAt,
`statusHistory[] { from, to, changedBy, changedByRole, note, at }`.

Indexes: **`{studentId, internshipId}` unique** (`one_application_per_student`, IJB-20) · `{internshipId, appliedAt}` ·
`{studentId, appliedAt}` · `status` · `{companyId, status, appliedAt}`.

## auditlogs

actorId, actorEmail, actorRole, `action` (enum, see `AUDIT_ACTIONS`), targetType, targetId, summary, metadata, at.
Indexes: `at` · `{action, at}` · `{actorId, at}` · `{targetType, targetId, at}`.

## changelogentries

slug (**unique**), chapter, title, tagline, date, dateIsVerified, sprint, category, summary, problem, implementation,
technical, collaboration, testing, storyIds[], `workStatus` (`planned|in_progress|completed|verified`),
`publishState` (`draft|published|archived`), publishedAt, `origin` (`static|cms`),
`contributors[] { memberId, contribution, verifiedBy, verifiedAt }`,
`images[] { key, origin (storage|public), type (before|initial|improved|after|final|gallery), pairId, caption, alt, order, width, height, mime, size, downloadName, source, uploadedBy, uploadedAt }`,
links[].
Index: `slug` unique · `{publishState, chapter, date}`.

## teammembers

name, slug (**unique**), `roles[] { role, fromSprint }` (records the PO/SM rotation), githubUsername, order.

## platformsettings (singleton `key: 'platform'`)

platformName, `studentAccessPolicy` (`ANY_ACCOUNT|VERIFIED_EMAIL|UNIVERSITY_EMAIL`), `universityDomains[] { domain, name }`
(default `ecu.edu.eg`).

## ratelimits

`key` (bucket:subject:window, **unique**), count, `expiresAt` (**TTL index**). Fixed-window limits shared across instances.

## Pagination

Every list is paginated server-side with a bounded page size (`pageArgs`, max 100). No list endpoint returns an
unbounded result set.
