# Internship & Job Board

University team project for **SET 312 Agile Software Engineering** (Group 2, Project 8).

Recruiters publish internships with requirements and a deadline, a university **Career Office** approves them,
and **students** apply with a CV link and follow every status change. A separate **Development Journey** site
documents how the product was built, chapter by chapter, with real before/after screenshots.

| Site | Default URL | What it is |
|---|---|---|
| Platform (`apps/web`) | http://localhost:3000 | The Internship & Job Board for students, recruiters, Career Offices and the Owner |
| Development Journey (`apps/changelog`) | http://localhost:3001 | Public, scroll-driven changelog with screenshots and downloads |

**Key rule:** applications close at the end of the deadline day, a student can apply once per posting, and status
only moves forward (`APPLIED → SHORTLISTED → INTERVIEW → OFFER`), except to `REJECTED`. `OFFER` and `REJECTED` are final.

## Team

| Name | Scrum role (Sprints 0–2) |
|---|---|
| Ahmed ElGendy | Product Owner |
| Ahmed Elbarazany | Scrum Master |
| Abdelaziz Amir | Developer |
| Mohamed Alaa | Developer |
| Mohamed Amr | Developer |

## Tech stack

Next.js 16 (App Router, TypeScript strict) · Auth.js v5 with Google OAuth · MongoDB + Mongoose · Tailwind CSS 4 with
shadcn-style components · Zod · React Hook Form · TanStack Table · Recharts · Motion · Vitest · Cucumber · Playwright ·
GitHub Actions · Docker Compose.

```
apps/web          Main platform (port 3000)
apps/changelog    Development Journey (port 3001)
packages/core     Pure domain rules: state machine, deadlines, validation, permissions, identity rules
packages/db       Mongoose connection and models (with the indexes the rules depend on)
packages/services Business logic with server-side authorization (used by both apps, tests and BDD)
packages/storage  Screenshot storage: local disk or any S3-compatible bucket
tests/            unit · integration (in-memory MongoDB) · e2e (Playwright)
features/         Gherkin scenarios + step definitions
content/          Verified changelog entries and team roles (imported into MongoDB)
docs/             Architecture, schema, permissions, business rules, setup and deployment guides
scripts/          dev DB, demo seed, owner bootstrap, changelog import, screenshot capture, E2E server
```

## Prerequisites

- **Node.js 22 LTS or newer** (`node -v`) and npm
- A MongoDB database: **MongoDB Atlas free tier** (recommended) or the built-in local dev database (`npm run db:local`, no install needed)
- Google OAuth credentials for real sign-in: see **[docs/auth-google-setup.md](docs/auth-google-setup.md)**
- Optional: Docker for the production-like stack

## Getting started

```bash
git clone <repo-url> ijb-platform && cd ijb-platform
npm ci
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
```

Edit `.env`:

1. `MONGODB_URI`: your Atlas connection string, **or** run `npm run db:local` in a separate terminal and use
   `mongodb://127.0.0.1:27018/?directConnection=true`.
2. `AUTH_SECRET`: generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
3. `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`: from Google Cloud ([guide](docs/auth-google-setup.md)).
4. `INITIAL_OWNER_EMAIL`: the Google account that becomes the first Owner.
5. For local development without Google you may set `ENABLE_TEST_AUTH=true` (see below).

```bash
npm run seed:demo             # optional: fictional demo data (@ijb.test accounts)
npm run changelog:import      # load the Development Journey chapters and team
npm run dev                   # platform on :3000 + journey on :3001
```

### Test sign-in (development only)

With `ENABLE_TEST_AUTH=true` and a non-production `NODE_ENV`, the login page shows a **Test sign-in** form that
accepts only `@ijb.test` addresses. Roles still come from the same trusted rules. With demo data:

| Email | Role |
|---|---|
| `owner@ijb.test` | Owner (via `INITIAL_OWNER_EMAIL=owner@ijb.test` or the seed) |
| `career@ijb.test` | Career Office admin (ECU Career Center) |
| `recruiter@ijb.test` | Recruiter (Nile Analytics) |
| `talent@ijb.test` | Recruiter (Pyramid Software) |
| `student@ijb.test` | Student (any other `@ijb.test` address also becomes a student) |

The production server refuses to start serving if `ENABLE_TEST_AUTH=true`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Both apps in development (`dev:web`, `dev:changelog` for one) |
| `npm run build` | Production builds of both apps |
| `npm run typecheck` | TypeScript for packages, tests and both apps |
| `npm run lint` | ESLint, fails on any warning |
| `npm test` | Vitest unit + integration tests (`test:unit`, `test:integration`, `test:coverage`) |
| `npm run bdd` | Cucumber Gherkin scenarios in `features/` |
| `npm run test:e2e` | Playwright 10-step hiring journey (starts its own isolated stack on :3100) |
| `npm run db:local` | Local persistent MongoDB on :27018 (data in `.data/mongo`) |
| `npm run seed:demo` | Fictional demo data (`-- --reset` to recreate) |
| `npm run changelog:import` | Import `content/` into MongoDB (`-- --update` to refresh static entries) |
| `npm run bootstrap:owner -- --email you@example.com` | Promote an existing user to Owner (idempotent) |
| `npm run screenshots` | Re-capture changelog screenshots (see the script header) |

## Testing

- **Unit** (`tests/unit`): state machine, timezone-safe deadlines, URL safety, validation schemas, permissions, Google claim validation, role resolution.
- **Integration** (`tests/integration`): services against a real in-memory MongoDB, covering IDOR, privilege escalation, duplicate races, atomic updates, deadlines, audit logs and changelog media.
- **BDD** (`features/`): Gherkin scenarios for the deadline, duplicates, the status transitions (Scenario Outline), approval visibility and access control.
- **E2E** (`tests/e2e`): student signs in → recruiter creates → Career Office approves → student discovers and applies → duplicate refused → recruiter shortlists → interview → offer.

See [docs/testing.md](docs/testing.md) for details and the latest recorded results.

## Deployment

Docker Compose (MongoDB + platform + journey + a tools image for scripts) is described in
[docs/deployment.md](docs/deployment.md). Both domains are configurable (`WEB_URL`, `CHANGELOG_URL`); DNS and TLS are
not assumed.

## Documentation

[Architecture](docs/architecture.md) · [Database schema](docs/database-schema.md) · [Permissions matrix](docs/permissions-matrix.md) ·
[Business rules](docs/business-rules.md) · [Implementation plan & story map](docs/implementation-plan.md) ·
[Google OAuth setup](docs/auth-google-setup.md) · [Deployment](docs/deployment.md) · [Testing](docs/testing.md) ·
Project docs: [vision](docs/project/vision.md), [Definition of Done](docs/project/definition-of-done.md), [feedback](docs/project/feedback.md),
[stories](docs/requirements/stories.md), [estimation](docs/requirements/estimation.md), [forecast](docs/requirements/forecast.md).
