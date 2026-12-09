# AI Log

How our team used AI tools on the Internship & Job Board, and how we checked what they produced.

**Tools:** Claude (chat) for planning, explanations and drafting code; Claude Code (in VS Code) for changes inside the repository.

**Our rules for AI use**

1. **A person owns every change.** The person who commits a change must be able to explain it and its test. AI drafts. The team member reads it, applies it, and commits it from their own account.
2. **Nothing is merged on trust.** Every AI-assisted change goes through the same gate as any other change: typecheck, lint, unit, integration and API tests, Gherkin scenarios, E2E, a Docker build in CI, and a review by a teammate.
3. **No secrets and no real data.** We never pasted `.env` values, OAuth secrets or real personal data into an AI tool. Demo data is invented (`@ijb.test`).
4. **AI does not run git for us.** For our own pull requests we asked Claude Code not to commit or push. It stopped after each step and suggested a commit message, and we made the commit ourselves.

---

## Log

| Date | Who | Tool | What we used it for | How we verified it | What we changed or rejected |
|---|---|---|---|---|---|
| 26 Nov | Ahmed ElGendy | Claude, Claude Code | Sprint 0 walking skeleton (repo structure, CI workflow, Definition of Done, vision) from our Week 4 stories | Lint, tests and Gherkin ran locally; CI ran green on GitHub | Claude Code added a `Co-Authored-By: Claude` line to these commits. We removed it from our commit messages and record the AI use in this log instead |
| 3 Dec | Ahmed ElGendy | Claude | Read the project brief and the dev-server log of an early prototype. The prototype had been built in one go and had no git history | Compared the prototype with the brief's rules ("no upload-everything commit", every member commits) | **Rejected** the prototype as a submission and kept it only as a reference |
| 7 Dec | Ahmed Elbarazany | Claude Code | Rebuilt the platform as `api/` (NestJS + MongoDB), `web/` and `changelog/` (Next.js), with tests, Gherkin and a Docker stack | Full local run on 7 Dec, recorded in `docs/testing.md`: typecheck and lint exit 0; 189 Vitest tests passed (103 unit, 67 integration, 19 API HTTP); 19 Gherkin scenarios / 93 steps passed; E2E 17/17 (the 10-step hiring journey plus 7 experience and accessibility checks); production builds of the API, web and changelog; `npm audit` 0 vulnerabilities; the production API refuses to start with test sign-in enabled. Not checked that day: GitHub Actions and the Docker builds (not pushed yet, no Docker on the machine) and a complete real Google sign-in | Follow-up fixes committed the same day: optional `MONGODB_DNS_SERVERS` for `mongodb+srv` on a broken local DNS (`d60d775`) and sign-out from the account menu and command palette (`6941b42`). Coverage was 61%, below the 80% target; it was recorded as open in `docs/testing.md`, not claimed as met |
| 8 Dec | Ahmed ElGendy | Claude Code | The CI job "Docker images build" was red on `main`. Claude Code read the log, found `TS5083: Cannot read file '/app/tsconfig.base.json'` and added the missing `COPY` to the three Dockerfiles | It reproduced the build step without the file (same error) and with it (build passes). Then the real Docker job went green on PR #3 | Kept the change to three lines. Did **not** accept a stray `package-lock.json` change that came from a local `npm install` |
| 8 Dec | Ahmed ElGendy | Claude Code | Restored `lab6/`, `week5/` and their docs, which the restructure had dropped | `git diff` against the archive branch showed no differences; lint still passed | Added the Python lab folders to the ESLint ignore list |
| 8 Dec | Ahmed ElGendy | Claude Code | Ran the test suite locally before pushing | Integration and API tests failed **only on our Windows / Node 24 machine**. We did not trust the AI's guess that this was "environment only" until CI (Linux, Node 22) ran the same tests green on PR #3 | No code changed. Lesson: the CI run, not the AI's explanation, decides |
| 8 Dec | Ahmed ElGendy | — | The E2E (Playwright) job failed once on PR #3 after a one-line comment change | Re-ran the job and it passed. Nothing the test exercises had changed, so it was a flaky run, not a bug | None |
| 9 Dec | Mohamed Alaa | Claude | Drafted `features/apply_cv_link.feature` (IJB-19), plus a step that checks the exact CV link error | Every expected message was checked against `shared/src/url-safety.ts` by running the real schema on each link. CI ran the scenarios green on PR #5, and Ahmed reviewed the PR | Review found an indentation nit |
| 9 Dec | Abdelaziz Amir | Claude | Drafted the IJB-20 scenario "applying to a different internship is still allowed" and its two steps | Cucumber dry-run (every step defined), typecheck and lint. CI ran the scenario green on PR #6, and Ahmed reviewed the PR | — |
| 9 Dec | Mohamed Amr | Claude | Found that `slugify()` returned an empty slug for Arabic company names; drafted unit tests and a `keepArabic` option | TDD: the new tests failed first, then passed. All 112 unit tests, typecheck and lint pass. _(add PR number and CI result)_ | Kept file download names ASCII-only, because non-ASCII text in HTTP headers can break downloads |
| 9 Dec | Ahmed Elbarazany | Claude Code | Branch `final-evaluation-fixes`: 303 new tests to raise coverage above the 80% requirement, the 80% threshold in `vitest.config.ts`, and the Journey updates (Sprint dates, PO/SM rotation, user feedback, Sprint 4 retro) from the team's data | typecheck, lint, `test:coverage` (501 tests; statements 96.42%, lines 96.99%), `bdd` (27 scenarios) and `build` all passed at `4f812cc`; no domain logic is mocked in the new tests; CI and a teammate's review on the pull request | Suspected source bugs the new tests found were listed in the pull request, not fixed in it. On request for this branch, Claude Code made the commits and pushed them (an exception to rule 4 above); a teammate reviews and merges |

---

## What we learned

- **AI is fast, but speed showed in our process.** The 7 December rebuild arrived as a few very large commits in one day. That made it harder to show small, reviewed increments. From then on, every change went through a branch, a pull request and a teammate's review.
- **Verify with tools, not with the AI's explanation.** Twice an AI explanation was plausible ("environment only", "flaky"). We accepted it only after CI confirmed it.
- **Small AI changes are easier to own.** The changes each member could explain best were the small ones with one clear test.
