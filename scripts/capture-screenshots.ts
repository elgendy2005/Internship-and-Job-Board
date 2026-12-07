/**
 * Captures REAL screenshots for the Development Journey.
 *
 *  - "before" shots come from the team's Sprint 0 walking skeleton (oldProject), run locally:
 *      cd oldProject && npm ci && npm run seed && npm run build && PORT=3200 npm start
 *  - "after" shots come from this platform running in development with demo data:
 *      npm run db:local · npm run seed:demo · npm run dev:web   (ENABLE_TEST_AUTH=true)
 *
 *   npm run screenshots                     (BEFORE_URL defaults to http://localhost:3200)
 *
 * Output: changelog/public/changelog/<chapter>/<name>.png. Only fictional demo data is shown.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { Application, connectDb, disconnectDb, Internship, User } from '@ijb/api/database';

const WEB = process.env.CAPTURE_WEB_URL ?? 'http://localhost:3000';
const BEFORE = process.env.BEFORE_URL ?? 'http://localhost:3200';
const OUT = path.resolve('changelog/public/changelog');
const VIEWPORT = { width: 1440, height: 900 };

await connectDb();
const ids = {
  analyst: String((await Internship.findOne({ title: 'Data Analyst Intern' }))!._id),
  rejected: String((await Internship.findOne({ status: 'REJECTED' }))!._id),
  pending: String((await Internship.findOne({ status: 'PENDING', title: /Frontend/ }))!._id),
  devops: String((await Internship.findOne({ title: 'DevOps Co-op' }))!._id),
  ownerUser: String((await User.findOne({ email: 'student@ijb.test' }))!._id),
};
const student = await User.findOne({ email: 'student@ijb.test' });
const studentApp = await Application.findOne({ studentId: student!._id, status: 'INTERVIEW' });
const recruiterApp = await Application.findOne({ internshipId: ids.analyst, status: 'SHORTLISTED' });
await disconnectDb();

const browser: Browser = await chromium.launch();

async function session(email?: string, viewport = VIEWPORT): Promise<Page> {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1.25, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  if (email) {
    await page.goto(`${WEB}/login`);
    if (!(await page.locator('#test-email').isVisible())) await page.locator('summary').click();
    await page.fill('#test-email', email);
    await page.click('[data-testid=test-login-form] button[type=submit]');
    await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120_000 });
  }
  return page;
}

async function shot(page: Page, url: string, chapter: string, name: string, opts: { full?: boolean; before?: (p: Page) => Promise<void> } = {}) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 180_000 });
  await page.waitForTimeout(400);
  if (opts.before) await opts.before(page);
  mkdirSync(path.join(OUT, chapter), { recursive: true });
  const file = path.join(OUT, chapter, `${name}.png`);
  await page.screenshot({ path: file, fullPage: opts.full ?? false });
  console.log('✔', path.relative(process.cwd(), file));
}

// ---- BEFORE: the Sprint 0 walking skeleton -------------------------------------------------
const old = await session();
await shot(old, `${BEFORE}/`, 'foundation', 'before-walking-skeleton-home');
await shot(old, `${BEFORE}/recruiter`, 'internships', 'before-recruiter-coming-soon');
await shot(old, `${BEFORE}/career-office`, 'approvals', 'before-career-office-coming-soon');
await shot(old, `${BEFORE}/internships`, 'discover-apply', 'before-internships-coming-soon');
await shot(old, `${BEFORE}/my-applications`, 'applications', 'before-my-applications-coming-soon');

// ---- AFTER: the new platform ----------------------------------------------------------------
const anon = await session();
await shot(anon, `${WEB}/`, 'foundation', 'after-landing');
await shot(anon, `${WEB}/login`, 'authentication', 'after-sign-in');
await shot(anon, `${WEB}/internships`, 'discover-apply', 'after-browse-internships');
await shot(anon, `${WEB}/internships?q=python&sort=deadline`, 'discover-apply', 'search-and-filters');

const owner = await session('owner@ijb.test');
await shot(owner, `${WEB}/owner`, 'owner-dashboard', 'overview', { full: true });
await shot(owner, `${WEB}/owner/users`, 'owner-dashboard', 'user-management');
await shot(owner, `${WEB}/owner/users/${ids.ownerUser}`, 'owner-dashboard', 'user-detail-role-control');
await shot(owner, `${WEB}/owner/audit`, 'owner-dashboard', 'audit-log');
await shot(owner, `${WEB}/owner/settings`, 'owner-dashboard', 'platform-settings');
await shot(owner, `${WEB}/owner/companies`, 'companies', 'company-management');
await owner.goto(`${WEB}/owner/companies`, { waitUntil: 'networkidle' });
const companyHref = await owner.locator('[data-testid=companies-table] a').first().getAttribute('href');
await shot(owner, `${WEB}${companyHref}`, 'companies', 'authorized-recruiter-emails', { full: true });
await shot(owner, `${WEB}/owner/career-offices`, 'career-offices', 'career-office-management');
await owner.goto(`${WEB}/owner/career-offices`, { waitUntil: 'networkidle' });
const officeHref = await owner.locator('[data-testid=offices-table] a').first().getAttribute('href');
await shot(owner, `${WEB}${officeHref}`, 'career-offices', 'office-administrators');

const recruiter = await session('recruiter@ijb.test');
await shot(recruiter, `${WEB}/recruiter`, 'companies', 'recruiter-dashboard');
await shot(recruiter, `${WEB}/recruiter/internships/new`, 'internships', 'after-create-internship-form', {
  before: async (p) => {
    await p.fill('#title', 'Cloud Infrastructure Intern');
    await p.fill('#description', 'Help the platform team automate infrastructure with Terraform and improve monitoring dashboards for our analytics products.');
    await p.fill('#location', 'Cairo, Egypt');
    await p.selectOption('#workArrangement', 'HYBRID');
    await p.selectOption('#type', 'SUMMER');
    await p.fill('#skillsText', 'Terraform, Linux, Grafana');
  },
});
await shot(recruiter, `${WEB}/recruiter/internships`, 'internships', 'internship-management-table');
await shot(recruiter, `${WEB}/recruiter/internships/${ids.analyst}`, 'internships', 'internship-detail-review-history', { full: true });
await shot(recruiter, `${WEB}/recruiter/internships/${ids.rejected}`, 'approvals', 'rejection-reason-for-recruiter');
await shot(recruiter, `${WEB}/recruiter/applicants`, 'applications', 'recruiter-applicants');
if (recruiterApp) await shot(recruiter, `${WEB}/recruiter/applicants/${recruiterApp._id}`, 'applications', 'recruiter-status-workflow');

const officer = await session('career@ijb.test');
await shot(officer, `${WEB}/career-office`, 'approvals', 'after-career-office-dashboard');
await shot(officer, `${WEB}/career-office/pending`, 'approvals', 'pending-review-queue');
await shot(officer, `${WEB}/career-office/review/${ids.pending}`, 'approvals', 'review-decision-panel');
await shot(officer, `${WEB}/career-office/history`, 'approvals', 'review-history');

const stu = await session('student@ijb.test');
await shot(stu, `${WEB}/student`, 'authentication', 'student-dashboard-after-sign-in');
await shot(stu, `${WEB}/internships/${ids.devops}`, 'discover-apply', 'after-internship-details-apply', {
  before: async (p) => {
    if (await p.locator('#cvUrl').isVisible()) await p.fill('#cvUrl', 'https://example.com/cv/mariam-student.pdf');
  },
});
await shot(stu, `${WEB}/internships/${ids.analyst}`, 'discover-apply', 'duplicate-application-protection');
await shot(stu, `${WEB}/student/applications`, 'applications', 'after-my-applications');
if (studentApp) await shot(stu, `${WEB}/student/applications/${studentApp._id}`, 'applications', 'application-status-timeline', { full: true });

// Responsive views for the final chapter.
const phone = { width: 390, height: 844 };
const mobileStudent = await session('student@ijb.test', phone);
await shot(mobileStudent, `${WEB}/student/applications`, 'releases', 'mobile-my-applications');
const mobileAnon = await session(undefined, phone);
await shot(mobileAnon, `${WEB}/internships`, 'releases', 'mobile-browse');
await shot(owner, `${WEB}/owner`, 'releases', 'final-owner-overview');

await browser.close();
console.log('Done.');
