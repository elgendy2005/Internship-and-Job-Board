# Architecture (v0.3.0: separate API)

## Overview

```
                        ┌──────────────────────────────── api/ (NestJS 12, :4000) ───────────────────────────────┐
 Browser ──► web/ (Next.js, :3000) ──┐  │ guards: session → CSRF → roles → owner rate limit                          │
   │   server components / actions ──┼──►│ controllers ─► src/domain (rules, authorization, audit) ─► src/database ─► MongoDB
   └── /api/* same-origin proxy ─────┘  │                                     └─► src/storage (disk | S3) ─► screenshots
 Browser ──► changelog/ (Next.js, :3001) ──► /api/journey/* (published data, media, ZIPs)                           │
                        └────────────────────────────────────────────────────────────────────────────────────────┘
 shared/ (@ijb/shared): enums, labels, Zod schemas, pure rules and the API response types. Used by all three.
```

Three independently deployable projects in one repository:

| Project | Package | Role | Holds secrets? |
|---|---|---|---|
| `api/` | `@ijb/api` | NestJS REST API. The only process that talks to MongoDB and storage, signs sessions and runs Google OAuth. | Yes: `MONGODB_URI`, `AUTH_SECRET`, Google client secret |
| `web/` | `@ijb/web` | Next.js frontend for students, recruiters, Career Offices and the Owner. | No |
| `changelog/` | `@ijb/changelog` | Next.js Development Journey site. | No |
| `shared/` | `@ijb/shared` | Contracts shared by all three. No framework or database code. | No |

An ESLint rule (`no-restricted-imports`) fails the build if a frontend imports `mongoose`, `mongodb`, `sharp`,
`next-auth` or anything from `@ijb/api`.

## API layers

| Layer | Location | Responsibility |
|---|---|---|
| HTTP | `api/src/modules/*.controller.ts` | Routing, query parsing, file uploads, CSV/ZIP streaming. Thin: one domain call per route. |
| Cross-cutting | `api/src/http/` | `SessionGuard`, `CsrfGuard`, `RolesGuard` (+ `@Roles`), `OwnerWriteRateLimitGuard`, `ApiExceptionFilter`, session/OAuth cookies, CSV writer, OpenAPI helper. |
| Domain | `api/src/domain/` | **The security boundary.** Each function takes a `ServiceContext` (actor loaded from MongoDB, clock, timezone), authorizes, scopes queries by organization, validates with the shared Zod schemas and writes audit logs. |
| Data | `api/src/database/` | Mongoose models, indexes, connection cache (optional custom DNS for `mongodb+srv`). |
| Storage | `api/src/storage/` | `StorageAdapter` with `LocalDiskAdapter` and `S3Adapter` (AWS S3, Cloudflare R2, MinIO). |

The domain layer is used unchanged by the HTTP controllers, the integration tests, the Gherkin steps and the
operational scripts, so what is tested is what runs. Interactive API documentation (Swagger UI) is served at
`/api/docs`, with request bodies generated from the same Zod schemas the domain validates with.

### Error contract

Every error response is `{ "error": { "code", "message", "fieldErrors"?, "requestId"? } }`. Domain errors map to
400 (`VALIDATION`), 401, 403, 404, 409 (`CONFLICT`) and 429 (`RATE_LIMITED`); anything unexpected is logged with
its request id and answered with a generic 500. Messages are always safe to show to users.

## Request lifecycle (authenticated)

1. **Browser → web.** `proxy.ts` redirects to `/login` if there is no `ijb_session` cookie on a protected path (a convenience, not a control).
2. **web → API (server side).** Pages and Server Actions call `api()` in `web/src/lib/api/server.ts`, which forwards the visitor's cookies and the `X-IJB-CSRF: 1` header to `API_INTERNAL_URL`. A 404 renders the not-found page, a 401 redirects to sign-in.
3. **API guards.** `SessionGuard` verifies the cookie (HS256 JWT with only `{ uid, sv }`), **reloads the user from MongoDB**, rejects suspended users and stale `sessionVersion`s (clearing the cookie), and refreshes the cookie daily. `CsrfGuard` requires the header on every write and rejects foreign `Origin`s. `@Roles` rejects the wrong role early.
4. **Domain.** The controller builds a `ServiceContext` and calls one domain function, which authorizes again and scopes every query (`companyId`, `careerOfficeId`, `studentId`) by the actor from the database, never by IDs from the browser.
5. **Browser → API directly** (same origin through the `/api/*` rewrite) is used only for OAuth redirects, media, CSV exports and the activity feed.

## Authentication (owned by the API)

- `GET /api/auth/signin/google` creates PKCE, `state` and `nonce` with `openid-client`, keeps them in an
  encrypted 10-minute `ijb_oauth` cookie (JWE, A256GCM) and redirects to Google.
- `GET /api/auth/callback/google` checks the transaction, exchanges the code (PKCE), verifies the ID token
  (signature, `iss`, `aud`, `exp`, `nonce`), re-validates the claims with `validateGoogleClaims` and calls
  `signInWithIdentity`. It then sets `ijb_session` (`httpOnly`, `SameSite=Lax`, `Secure` in production) and redirects
  to a sanitised same-origin path (`safeCallbackPath`).
- The redirect URI did not change in the split (`{WEB_URL}/api/auth/callback/google`), because the web app proxies `/api/*` to the API.
- Identity rules are unchanged: the key is `(provider, sub)`, accounts are never auto-linked by email, roles come
  from `resolveRole` (Owner kept; verified `INITIAL_OWNER_EMAIL`; Owner grants; verified allowlisted emails), and
  `@ecu.edu.eg` is a university badge only.
- `POST /api/auth/test-login` (`@ijb.test` only) exists only outside production with `ENABLE_TEST_AUTH=true`; the API
  refuses to boot if it is enabled with `NODE_ENV=production`, and the route answers 404 otherwise.

## Concurrency and integrity

- Duplicate applications: unique compound index `(studentId, internshipId)`; E11000 becomes a 409.
- Saved internships: unique `(studentId, internshipId)`; saving twice is a no-op.
- Review decisions: `findOneAndUpdate({ _id, status: 'PENDING', careerOfficeId })`, so a posting is decided once.
- Status changes: compare-and-set on the current status plus `$push` to the history in one atomic update.
- One email per organization: unique multikey index on `authorizedEmails.email` / `adminEmails.email`.

## Time

All deadlines use `PLATFORM_TIMEZONE` (default `Africa/Cairo`). `deadlineAt` is the end of the deadline day,
computed DST-safely in `shared/src/deadline.ts`. Every rule takes `now` as a parameter, so tests are deterministic.

## Development Journey

- Chapters come from `content/entries/*.json` (imported idempotently) and from the Owner CMS in the web app.
- The journey site reads `GET /api/journey` (published chapters, team, statistics derived from them).
- Committed screenshots are static files of the journey site. Uploaded ones are served by
  `/api/journey/media/...` **only while their chapter is published** (the Owner previews drafts through `/api/owner/journey/media/...`).
- Downloads (single image, chapter ZIP, before/after pair ZIP, full archive) are streamed by the API with
  `manifest.json` and `CAPTIONS.md`, and are rate limited.

## Frontend design system (v0.3)

OKLCH design tokens with a light and a dark theme (`next-themes`, system default, no flash), Geist type, an
indigo-violet brand gradient, and status colours reserved for status. The app shell has a collapsible sidebar
(remembered in a cookie), a glass top bar with breadcrumbs, a ⌘K command palette (`cmdk`), an activity popover and a
theme switch. Charts (Recharts) read the same CSS variables, so they follow the theme. Motion respects
`prefers-reduced-motion`. An axe accessibility scan runs in the E2E suite in both themes.

## Internationalisation

English ships through `next-intl`; `<html dir>` comes from the locale and layouts use logical properties only, so
an Arabic locale needs message files, not a rewrite. Most page copy is still inline English.

## Previous architecture (v0.2.0)

Until tag **`v0.2.0-monolith`** (branch `legacy/monolith`), `apps/web` was a single Next.js application that
rendered pages *and* contained the backend: Server Actions and Route Handlers called `packages/services`, which
used `packages/db` (Mongoose) directly, and Auth.js handled Google sign-in inside the web process. The journey site
opened its own database connection. The split moved that code into `api/` without changing the business rules; see
the "Separating the API" chapter of the Development Journey and `docs/diagrams/`.
