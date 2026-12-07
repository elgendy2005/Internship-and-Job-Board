# Architecture

## Overview

```
 Browser ──► apps/web (Next.js 16, :3000) ──┐
                                             ├─► packages/services ─► packages/db (Mongoose) ─► MongoDB
 Browser ──► apps/changelog (Next.js, :3001)─┘          │
                                                         ├─► packages/core (pure rules, Zod schemas)
                                                         └─► packages/storage (disk | S3) ─► screenshots
```

Two independent Next.js applications share one database and the same domain packages. They can be deployed on
different domains (`WEB_URL`, `CHANGELOG_URL`).

## Layers

| Layer | Location | Responsibility |
|---|---|---|
| Routes / pages | `apps/*/src/app` | Rendering, reading URL params. No business logic, no direct DB writes. |
| Features | `apps/web/src/features/*` | Client components plus Server Actions. A Server Action calls exactly one service through `runAction`. |
| Services | `packages/services` | **The security boundary.** Each function takes a `ServiceContext` (actor loaded from MongoDB, clock, timezone), authorizes, scopes queries by organization, validates with Zod and writes audit logs. |
| Core | `packages/core` | Pure, framework-free rules: status state machine, deadline/timezone math, URL safety, identity rules, permission matrix, Zod schemas, story registry. |
| Data | `packages/db` | Mongoose models, indexes and the connection cache. |
| Storage | `packages/storage` | `StorageAdapter` with `LocalDiskAdapter` (dev / Docker volume) and `S3Adapter` (AWS S3, Cloudflare R2, MinIO). |

The same services are used by the UI, the integration tests, the Gherkin steps and the scripts, so what is tested is
exactly what runs.

## Request lifecycle (authenticated)

1. `proxy.ts` (Next 16 middleware) checks quickly for a session cookie on protected paths. This is a convenience, not a security control.
2. The role layout (`app/<role>/layout.tsx`) calls `requireRole()`, which decodes the Auth.js JWT (`{ uid, sv }`), **reloads the user from MongoDB**, compares `sessionVersion`, rejects suspended users and checks the role.
3. Pages call services with `getServiceContext()`. Services authorize again and scope every query (`companyId`, `careerOfficeId`, `studentId`) using the actor from the database, never IDs from the browser.
4. Mutations go through Server Actions (POST only, with Next.js Origin checks), which call services. Domain errors become safe user messages; anything else is logged and returned as a generic error.

## Authentication

Auth.js v5 with the Google provider (OIDC, PKCE + state + nonce), with JWT sessions and **no database adapter**.
`signIn` validates the ID-token claims (`packages/core/identity.ts`) and calls `signInWithIdentity` (`packages/services/auth.ts`):

- The identity key is `(provider, sub)`. If an email already belongs to a different identity, sign-in is refused; accounts are never auto-linked.
- The role is resolved with `resolveRole`: an existing Owner is kept; `INITIAL_OWNER_EMAIL` (verified) becomes Owner; an Owner grant (`ADMIN_GRANT`) is kept; a verified email on an active company or office allowlist becomes Recruiter or Career Office; everyone else is a Student.
- A role change bumps `sessionVersion`, which invalidates existing tokens.

A development-only Credentials provider (`test-login`, `@ijb.test` emails) exists only when `NODE_ENV !== 'production'`
and `ENABLE_TEST_AUTH=true`; environment validation makes the production server refuse to start with it enabled.

## Concurrency and integrity

- Duplicate applications: unique compound index `(studentId, internshipId)`. E11000 is mapped to a friendly 409.
- Review decisions: `findOneAndUpdate({ _id, status: 'PENDING', careerOfficeId })`, so a posting is decided exactly once.
- Status changes: compare-and-set on the current status plus `$push` to the history in the same atomic update.
- One email per organization: a unique multikey index on `authorizedEmails.email` / `adminEmails.email`, plus a service check across both collections.

## Time

All deadlines use `PLATFORM_TIMEZONE` (default `Africa/Cairo`). `deadlineAt` is the end of the deadline day
(23:59:59.999 local), computed DST-safely in `packages/core/deadline.ts`. Every rule takes `now` as a parameter, which
makes tests deterministic.

## Changelog / Development Journey

- Entries come from `content/entries/*.json` (static, verified, imported idempotently) and from the Owner CMS.
- Screenshots: committed ones are served from `apps/changelog/public/changelog/<chapter>/`; uploaded ones go through `StorageAdapter` and are served by `/media/...` **only if the entry is published**.
- Downloads: single images with meaningful names, chapter ZIP, before/after pair ZIP and the full archive. All are streamed, contain only published images, and include `manifest.json` + `CAPTIONS.md`.
- Statistics on the hero are computed from published entries and the story registry; nothing is hard-coded.

## Internationalisation

English ships today through `next-intl` (`apps/web/messages/en.json`), and `<html dir>` is derived from the locale.
Layouts use logical properties only (`ms-/me-/ps-/pe-`, `start/end`), and directional icons flip with `rtl:rotate-180`,
so adding `ar.json` and a locale switch does not require rewriting the UI. Most page copy is still inline English; it
needs to be extracted into message files before an Arabic release.
