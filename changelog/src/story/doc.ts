/**
 * The project story, transcribed from the team's "Internship & Job Board — Project Documentation"
 * (SET 312, Group 2, December 2026). Every block cites the section it comes from (`src`).
 *
 * Items the documentation itself still marks "[To complete]" are kept as `pending` and shown as
 * such in the journey: nothing here is filled in, estimated or invented.
 */

export const DOC_TITLE = 'Internship & Job Board — Project Documentation';

/** Course details: the instructor as named in the documentation and the evaluation form; the TAs as given by the team. */
export const COURSE = {
  name: 'Agile Software Engineering',
  code: 'SET 312',
  instructor: 'Dr Cherry Aly',
  teachingAssistants: ['Hager Rabea', 'Doaa Amin'],
  university: 'Egyptian Chinese University',
  group: 'Group 2 · Project 8',
} as const;

export interface Act {
  id: string;
  /** Short label on the rail. */
  label: string;
  /** Small line above the label on the rail: a real date or the documentation section. */
  meta: string;
  /** Optional guide hint shown when the act is in view (the presenter's helper). */
  hint?: string;
}

export const ACTS: Act[] = [
  {
    id: 'start',
    label: 'The project',
    meta: 'SET 312 · Group 2',
    hint: 'Scroll at your own pace. I will point out what each part of the story shows.',
  },
  {
    id: 'problem',
    label: 'Problem & vision',
    meta: '§2',
    hint: 'Openings scattered across social media and email collapse into one trusted board as you scroll.',
  },
  {
    id: 'scope',
    label: 'Four MVP epics',
    meta: '§3.1',
    hint: 'Follow one internship from the company, through the Career Office, to a student and back to the recruiter.',
  },
  {
    id: 'rule',
    label: 'The key rule',
    meta: '§3.2 · §7',
    hint: 'Drag the clock past midnight, submit twice, or try an illegal status jump. These are the real rule checks from the code.',
  },
  {
    id: 'backlog',
    label: 'Backlog & story map',
    meta: '§4',
    hint: 'Fifteen stories settle under the five activities of the story map. Everything above the line is the MVP.',
  },
  {
    id: 'estimation',
    label: 'Estimation & forecast',
    meta: '13 Nov 2026 · §5.2',
    hint: 'Every story is sized against IJB-10, the 2-point reference story.',
  },
  {
    id: 'process',
    label: 'How we worked',
    meta: '§5.1 · §5.3 · §5.4',
    hint: 'One loop per Sprint. Items the documentation still marks “to complete” are shown as pending.',
  },
  {
    id: 'dod',
    label: 'Definition of Done',
    meta: '§5.5 · §5.6',
    hint: 'This is a real pull request (#5) travelling from its branch to main.',
  },
  {
    id: 'architecture',
    label: 'Architecture',
    meta: '§6 · §6.1',
    hint: 'Keep scrolling: one application request travels through every layer of the system.',
  },
  {
    id: 'build',
    label: 'Building it',
    meta: '26 Nov – 9 Dec 2026',
    hint: 'Each marker is a published chapter. Open any chapter for its screenshots and details.',
  },
  {
    id: 'quality',
    label: 'Quality assurance',
    meta: '§8',
    hint: 'The scenarios below replay the real Gherkin files; the counts come from the latest recorded run.',
  },
  {
    id: 'feedback',
    label: 'User feedback',
    meta: '9 Dec 2026',
    hint: 'Three people used the deployed site on their own. Each finding became a backlog story.',
  },
  {
    id: 'team',
    label: 'Team contributions',
    meta: '§10 · 8–9 Dec 2026',
    hint: 'Each member’s moment is built from their own commits, pull requests and reviews.',
  },
  {
    id: 'run',
    label: 'Deploy & run',
    meta: '§9',
    hint: 'Both sites are deployed; the links open the live platform and this journey.',
  },
  { id: 'ai', label: 'Use of AI tools', meta: '§12' },
  { id: 'lessons', label: 'Lessons learned', meta: '§13' },
];

// §1, §2 --------------------------------------------------------------------------------------

export const SUMMARY =
  'A web platform that helps university students find summer internships and keep track of every application. Companies publish internships with requirements and a deadline, the university Career Office approves them, and students apply with a link to their CV and follow each application from “Applied” to “Offer” or “Rejected”.';

export const PROBLEM =
  'Students struggle to find summer internships. Openings are spread across social media and email, and students lose track of where they have applied and what happened to each application.';

export const VISION =
  'For university students looking for summer internships, who struggle to find openings and lose track of their applications, the Internship & Job Board is a web application that lists Career Office–approved internships, lets students apply with a CV link and shows the live status of every application in one place. Unlike scattered posts and email threads, our product gives students, recruiters and the Career Office one trusted, shared view of postings and applications.';

export const USERS = [
  {
    role: 'Student',
    goal: 'Find approved internships, apply once with a CV link, follow the status of every application',
  },
  {
    role: 'Company recruiter',
    goal: 'Publish internships, review applicants and move them through the hiring steps',
  },
  {
    role: 'Career Office',
    goal: 'Review and approve postings so students only see trusted opportunities',
  },
] as const;

/** Where openings were before (illustrative channel names from §2.1, no real posts). */
export const SCATTERED = ['Social media post', 'Email thread', 'Group chat', 'Forwarded flyer', 'Another email', 'Story repost', 'Spreadsheet'];

// §3 ------------------------------------------------------------------------------------------

export const EPICS = [
  {
    actor: 'Company',
    action: 'posts an internship with requirements and a deadline',
  },
  { actor: 'Career Office', action: 'approves postings' },
  { actor: 'Student', action: 'applies with a CV link' },
  {
    actor: 'Recruiter',
    action: 'moves the application: applied → shortlisted → interview → offer / rejected',
  },
] as const;

export const KEY_RULES = [
  {
    id: 'IJB-21',
    name: 'Deadline',
    meaning: 'Applications are accepted until 23:59:59 on the deadline day in the platform time zone (Africa/Cairo), and refused after it.',
  },
  {
    id: 'IJB-20',
    name: 'One application per posting',
    meaning: 'A student can apply to a posting only once. Applying to a different posting is still allowed.',
  },
  {
    id: 'IJB-25',
    name: 'Forward-only status',
    meaning: 'Applied → Shortlisted → Interview → Offer. Any open status can move to Rejected. Offer and Rejected are final.',
  },
] as const;

/** §7 Business rules implementation: where each rule is enforced. */
export const ENFORCEMENT = [
  {
    rule: 'Deadline (IJB-7, IJB-21)',
    where: 'shared/src/deadline.ts',
    how: 'Stores the end of the deadline day (23:59:59, Africa/Cairo) as deadlineAt. applyToInternship refuses an application when now > deadlineAt. The clock is injected so tests can fix the time.',
  },
  {
    rule: 'One application per posting (IJB-20)',
    where: 'MongoDB unique index (student, internship)',
    how: 'A unique compound index plus a pre-check in the service. Concurrent duplicate submissions get the same clear message.',
  },
  {
    rule: 'Forward-only status (IJB-24, IJB-25)',
    where: 'shared/src/application-status.ts',
    how: 'A state machine: a FORWARD table defines the only next step, any open status may move to REJECTED, and OFFER and REJECTED are terminal. Updates are applied atomically.',
  },
  {
    rule: 'Only approved postings are public (IJB-8, IJB-15)',
    where: 'every public query',
    how: 'Filters on status APPROVED; other postings return 404. A rejection requires a reason, which the recruiter can see.',
  },
  {
    rule: 'Safe CV links (IJB-19)',
    where: 'shared/src/url-safety.ts',
    how: 'Accepts only https links to public host names, and refuses javascript:, localhost and private network addresses.',
  },
  {
    rule: 'Ownership',
    where: 'every service call',
    how: 'Checks the role and organisation of the signed-in user, independent of the UI.',
  },
] as const;

export const BEYOND_MVP = 'IJB-9 (search and filter internships) was placed below the MVP line in the story map and planned for Sprint 4.';

// §4 ------------------------------------------------------------------------------------------

export const ACTIVITIES = ['Access Platform', 'Publish Internship', 'Review & Approve', 'Discover & Apply', 'Manage Applications'] as const;

// §5 ------------------------------------------------------------------------------------------

export const ROLES = [
  { role: 'Product Owner', early: 'Ahmed Ayman ElGendy', late: 'Mohamed Alaaeldin Elsaed' },
  { role: 'Scrum Master', early: 'Ahmed Elbarazany Khedr', late: 'Abdelaziz Amir Abdelaziz' },
  { role: 'CI/CD owner', early: null, late: 'Ahmed Elbarazany Khedr' },
] as const;
export const ROLES_NOTE =
  'Every member is a developer. The Product Owner and Scrum Master roles were rotated once, at the start of Sprint 3, as the brief requires. Ahmed Ayman ElGendy and Ahmed Elbarazany Khedr continue as developers, and Ahmed Elbarazany Khedr is the CI/CD owner.';

export const ESTIMATION = {
  scale: [1, 2, 3, 5, 8, 13],
  reference: {
    id: 'IJB-10',
    title: 'View Internship Details',
    points: 2,
    why: 'a read-only page with little business logic',
  },
  forecast:
    'The MVP (55 SP) was forecast over Sprints 1–3, which needs an average velocity of about 18–19 SP per Sprint. Search and filter (5 SP) and feedback fixes were planned for Sprint 4.',
};

export const SPRINTS = [
  {
    n: 0,
    dates: '26 Nov – 2 Dec 2026',
    goal: 'Set up the repository, CI pipeline, backlog, estimates, vision and Definition of Done',
    stories: [] as string[],
  },
  {
    n: 1,
    dates: '3 – 4 Dec 2026',
    goal: 'A recruiter can sign in and create a posting, and the Career Office can review and approve or reject it',
    stories: ['IJB-5', 'IJB-6', 'IJB-7', 'IJB-11', 'IJB-15'],
  },
  {
    n: 2,
    dates: '5 – 6 Dec 2026',
    goal: 'Students can discover approved internships and apply, with the deadline and one-application rules enforced',
    stories: ['IJB-8', 'IJB-10', 'IJB-19', 'IJB-20', 'IJB-21'],
  },
  {
    n: 3,
    dates: '7 – 8 Dec 2026',
    goal: 'Complete application tracking and status management; collect user feedback',
    stories: ['IJB-22', 'IJB-23', 'IJB-24', 'IJB-25'],
  },
  {
    n: 4,
    dates: '8 – 9 Dec 2026',
    goal: 'Search and filter, fixes from user feedback, and the v1.0 release',
    stories: ['IJB-9'],
  },
];
export const SPRINTS_NOTE =
  'The project brief reached the team late, so Sprints 1–4 were compressed into the days before the 10 December evaluation.';
/** How Jira was really used, as the team states it. */
export const JIRA_NOTE =
  'Our day-to-day record was GitHub: branches, pull requests, reviews and CI. Jira holds the backlog, the stories with their acceptance criteria and the estimates, but it was not updated during each Sprint.';

export const CEREMONIES = [
  {
    name: 'Sprint Planning',
    text: 'Stories chosen from the backlog, capacity checked and a Sprint goal written.',
  },
  {
    name: 'Daily stand-up',
    text: 'At least three short check-ins per Sprint on WhatsApp, logged by the Scrum Master.',
  },
  {
    name: 'Sprint Review',
    text: 'The working increment is shown and the Product Owner accepts or rejects each story.',
  },
  {
    name: 'Retrospective',
    text: 'Start / Stop / Continue, with one concrete action item carried into the next Sprint.',
  },
] as const;

export const DOD = [
  'All acceptance criteria of the story work as written.',
  'New logic is covered by unit tests, and the test suite passes.',
  'Any business-rule change has a Gherkin scenario, and the scenarios pass.',
  'Lint reports zero errors and zero warnings.',
  'The pull request is approved by at least one other team member.',
  'CI is green on the pull request and on main after the merge.',
  'A teammate can run the feature from the README on a clean checkout.',
  'Invalid input and rule violations return a message the user can understand.',
  'Only invented test data is used.',
  'The Product Owner has accepted the story in the Sprint Review.',
];

export const BRANCHING =
  'Each story is developed on its own branch named after the Jira key (for example IJB-19-cv-link-scenarios). The branch is merged into main only through a pull request with at least one approving review and a green CI run. Branch protection on main enforces this, and pull requests are merged with a merge commit so the individual commits stay in the history.';

// §6 ------------------------------------------------------------------------------------------

export const PROJECTS = [
  {
    dir: 'web/',
    tech: 'Next.js 16, Tailwind CSS 4',
    role: 'Frontend for students, recruiters, the Career Office and the platform owner, in light and dark themes.',
  },
  {
    dir: 'changelog/',
    tech: 'Next.js 16',
    role: '“Development Journey” site that documents how the product was built, with screenshots.',
  },
  {
    dir: 'api/',
    tech: 'NestJS 12, TypeScript, MongoDB (Mongoose)',
    role: 'REST API. The only process that talks to the database and storage, signs sessions, runs sign-in, and enforces every business rule.',
  },
  {
    dir: 'shared/',
    tech: 'TypeScript, Zod',
    role: 'Contracts used by all three: enums, validation schemas, pure business rules and API types.',
  },
] as const;
export const FRONTEND_NOTE =
  'Both frontends are API clients only. They hold no database credentials or secrets, and an ESLint rule fails the build if a frontend imports database or server code. Each frontend forwards /api/* requests to the API on its own origin, so session cookies stay first-party.';

export const LAYERS = [
  {
    layer: 'HTTP',
    where: 'api/src/modules',
    role: 'Routing and request parsing; one domain call per route',
  },
  {
    layer: 'Cross-cutting',
    where: 'api/src/http',
    role: 'Session, CSRF and role guards; rate limiting; error filter',
  },
  {
    layer: 'Domain',
    where: 'api/src/domain',
    role: 'Business rules, authorization and audit logging (the security boundary)',
  },
  {
    layer: 'Data',
    where: 'api/src/database',
    role: 'Mongoose models and indexes',
  },
  {
    layer: 'Storage',
    where: 'api/src/storage',
    role: 'Local disk or S3-compatible storage for screenshots',
  },
] as const;
export const LAYERS_NOTE =
  'The same domain functions are used by the HTTP controllers, the integration tests and the Gherkin step definitions, so what is tested is exactly what runs. Every error response has the same shape, { "error": { "code", "message", "fieldErrors" } }, and maps to 400, 401, 403, 404, 409 or 429.';

// §8 ------------------------------------------------------------------------------------------

export const TEST_LEVELS = [
  {
    level: 'Static',
    tool: 'TypeScript (strict), ESLint (zero warnings)',
    where: 'whole repository',
  },
  { level: 'Unit', tool: 'Vitest', where: 'tests/unit' },
  {
    level: 'Integration',
    tool: 'Vitest + in-memory MongoDB',
    where: 'tests/integration',
  },
  {
    level: 'API HTTP',
    tool: 'Vitest + supertest against the real NestJS app',
    where: 'tests/api',
  },
  { level: 'BDD', tool: 'Cucumber (Gherkin)', where: 'features/' },
  {
    level: 'End-to-end',
    tool: 'Playwright + axe accessibility checks',
    where: 'tests/e2e',
  },
] as const;

export const CI_JOBS = [
  'Typecheck, lint, unit + integration + API HTTP tests with coverage, and the Gherkin scenarios',
  'Production builds of the api, web and changelog projects',
  'The end-to-end journey with Playwright',
  'Docker image builds for the three projects',
];
export const CI_NOTE = 'GitHub Actions runs four jobs on every pull request and on every push to main. A pull request cannot be merged while any job is red.';

// §9 ------------------------------------------------------------------------------------------

export const RUN_LOCALLY = [
  { cmd: 'npm ci', note: '' },
  {
    cmd: 'cp .env.example .env',
    note: 'set ENABLE_TEST_AUTH=true for local demo sign-in',
  },
  {
    cmd: 'npm run db:local',
    note: 'local MongoDB on port 27018 (separate terminal)',
  },
  { cmd: 'npm run seed:demo', note: 'invented demo data (@ijb.test accounts)' },
  { cmd: 'npm run dev', note: '' },
];
export const ROLLBACK =
  'A bad release is rolled back by reverting its pull request on GitHub (or redeploying the previous release tag), which triggers CI and a fresh deployment of the last good version.';
export const DOCKER_NOTE =
  'docker compose up -d --build starts MongoDB, the API and both frontends. Secrets such as the Google OAuth client and the session secret are kept in .env, which is excluded from git.';

// §10 -----------------------------------------------------------------------------------------

/** "Main contributions" as written in §10 of the documentation, per team member slug. */
export const CONTRIBUTIONS: Record<string, { fullName: string; text: string }> = {
  'ahmed-elgendy': {
    fullName: 'Ahmed Ayman ElGendy',
    text: 'Product backlog (15 stories with acceptance criteria), story map, estimation and forecast; Sprint 0 repository setup; fixed the failing Docker CI build and restored the weekly lab work (PR #3); reviewed PRs #5 and #6; project documentation',
  },
  'ahmed-elbarazany': {
    fullName: 'Ahmed Elbarazany Khedr',
    text: 'Built the platform: NestJS API, Next.js frontends, MongoDB models, business rules, tests, Gherkin scenarios and the Docker stack',
  },
  'abdelaziz-amir': {
    fullName: 'Abdelaziz Amir Abdelaziz',
    text: 'Gherkin scenario and steps for IJB-20 “applying to a different internship is still allowed” (PR #6); reviewed PR #3',
  },
  'mohamed-alaa': {
    fullName: 'Mohamed Alaaeldin Elsaed',
    text: 'Executable CV link scenarios for IJB-19, including a step that checks the exact error reason (PR #5)',
  },
  'mohamed-amr': {
    fullName: 'Mohamed Amr Mohamed',
    text: 'Arabic company names kept in slugs, with the first unit tests for slugify (IJB-6); reviewed PR #3',
  },
};

// §12, §13 ------------------------------------------------------------------------------------

export const AI_RULES = [
  'The person who commits a change must be able to explain it and its test.',
  'Nothing AI-assisted is merged on trust: it passes the full CI pipeline and a teammate’s review like any other change.',
  'No secrets or real personal data are pasted into AI tools.',
  'For our own pull requests, the AI does not commit or push; the team member does.',
];
export const AI_INTRO =
  'The team used Claude (chat) for planning, explanations and drafting code, and Claude Code for changes inside the repository. Every use is recorded in docs/ai-log.md with how it was checked.';
export const AI_EXAMPLE =
  'When integration tests failed on a team member’s Windows machine, the AI suggested the cause was the local environment. The team accepted this only after the same tests passed in CI on Linux.';

export const LESSONS = [
  'Small, reviewed pull requests are easier to explain, test and trust than large commits made in one day.',
  'Branch protection should be switched on from Sprint 0, so every change goes through a pull request.',
  'A failing CI job is information, not noise: the red Docker build exposed a missing file that also affected the API image silently.',
  'Verify with tools, not with explanations: CI results decided whether a local failure was a real bug.',
];

/** The repository on GitHub; documents are linked on main. */
export const REPO_URL = 'https://github.com/elgendy2005/Internship-and-Job-Board';
export const docUrl = (path: string) => `${REPO_URL}/blob/main/${path}`;

/** §9.1 Where the application runs. */
export const DEPLOYED = {
  platform: 'https://set312.ecus.dev',
  journey: 'https://set312-journey.ecus.dev',
  hosting: 'Docker Compose (API, platform and journey) behind an HTTPS reverse proxy, with MongoDB Atlas.',
};

/** User feedback round, from docs/project/feedback.md (9 December 2026). */
export const FEEDBACK = {
  date: '9 Dec 2026',
  method:
    'Each user got the link to the deployed MVP (with invented test data) and one task, used the site on their own, and then told us in their own words what worked and what did not.',
  users: [
    {
      name: 'Ali',
      task: 'Find a remote internship related to Python',
      worked: 'Filters were easy: “Remote” cut the list from 6 to 2, and adding Python as a skill found the Machine Learning Research Intern at Nile Analytics.',
      issue: 'Some results had already closed. Suggested an “Open only” filter.',
    },
    {
      name: 'Omar',
      task: 'Read an internship’s details and start applying',
      worked: 'Duration, deadline and responsibilities were clear, and “Sign in to apply” went to Google sign-in without problems.',
      issue: 'Compensation showed “Not specified”, and during sign-in he could no longer see which internship he was applying to.',
    },
    {
      name: 'Mohamed',
      task: 'Understand how a company posts internships',
      worked: 'The four-step explanation was clear, and he liked that the Career Office reviews postings first.',
      issue: 'Did not know how to get his company email authorised. Suggested a contact link or a “Request access” button.',
    },
  ],
  /** Status exactly as in the repository: none of these is merged yet. */
  stories: [
    { id: 'IJB-26', title: '“Open only” filter on the internship search', points: 3, sprint: 'Sprint 4', status: 'To do' },
    { id: 'IJB-27', title: 'Internship title on the sign-in page when coming from “Sign in to apply”', points: 2, sprint: 'Sprint 4', status: 'To do' },
    { id: 'IJB-28', title: '“Request access” link with clear instructions in the Recruiters section', points: 2, sprint: 'Backlog', status: 'To do' },
    { id: 'IJB-29', title: 'Recruiters state paid or unpaid; the details page shows it clearly', points: 2, sprint: 'Backlog', status: 'To do' },
  ],
  learned: [
    'Search works well, but students expect results they can still apply to.',
    'Applying should keep its context: the user should always know which internship they are applying for.',
    'Recruiter onboarding is the least clear part of the product for a new visitor.',
  ],
};

/** Sprint 4 retrospective, from docs/project/retro-4.md. */
export const RETRO_4 = {
  start: [
    'Branch protection on main from day one',
    'Every change through a pull request with one reviewer',
    'Small commits with clear messages',
    'Updating Jira during each Sprint',
  ],
  stop: [
    'Updating Jira only at the end',
    'Large direct pushes to main (the 7 December rebuild and the “updates” commits)',
    'Editing files on the GitHub website instead of commenting in a review',
  ],
  continue: [
    'Gherkin scenarios for every key-rule change',
    'Checking AI output with CI and review before merging',
    'Fixing a red CI job before merging anything else',
  ],
  action: {
    owner: 'Abdelaziz Amir (Scrum Master)',
    text: 'Keep branch protection on and check that every merged pull request has a review and a green CI run.',
  },
};

/** Everything the documentation itself still lists as "[To complete]". Shown as pending, never filled in. */
export const PENDING = {
  roleRotation: 'New PO and SM for Sprints 3–4',
  ciOwner: 'CI/CD owner',
  sprintDates: 'Sprint dates',
  velocity: 'Completed story points per Sprint / Jira burndown',
  coverage: 'Coverage % from the latest CI run (target ≥ 80%)',
  release: 'Git tag v1.0',
};
