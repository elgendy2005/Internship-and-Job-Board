/**
 * Captures REAL "after" screenshots of v0.3.0 for the Development Journey, matching the
 * "before" images taken from tag v0.2.0-monolith (same demo data, same screens, same viewport).
 *
 *   npm run dev            # API :4000, web :3000, journey :3001 (ENABLE_TEST_AUTH=true, demo data seeded)
 *   npx tsx scripts/capture-v03-screenshots.ts
 *
 * Output (only fictional @ijb.test demo data is shown):
 *   changelog/public/changelog/redesign/after-*.png       light theme, pairs with before-*.png
 *   changelog/public/changelog/redesign/dark-*.png        dark theme gallery
 *   changelog/public/changelog/architecture/*.png         API docs
 *   changelog/public/changelog/improvements/*.png         saved, ⌘K, activity, CSV export
 * The ids of demo records are looked up through the API, never typed in.
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';

const WEB = process.env.CAPTURE_WEB_URL ?? 'http://localhost:3000';
const OUT = path.resolve('changelog/public/changelog');
const DESKTOP = { width: 1440, height: 900 };

const browser = await chromium.launch();

async function session(opts: { email?: string; scheme?: 'light' | 'dark'; viewport?: { width: number; height: number } } = {}): Promise<Page> {
  const ctx = await browser.newContext({ viewport: opts.viewport ?? DESKTOP, deviceScaleFactor: 1.25, reducedMotion: 'reduce', colorScheme: opts.scheme ?? 'light' });
  const page = await ctx.newPage();
  if (opts.email) {
    await page.goto(`${WEB}/login`);
    if (!(await page.locator('#test-email').isVisible())) await page.locator('summary').click();
    await page.fill('#test-email', opts.email);
    await page.click('[data-testid=test-login-form] button[type=submit]');
    await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120_000 });
  }
  return page;
}

async function json<T>(page: Page, apiPath: string): Promise<T> {
  const r = await page.request.get(`${WEB}/api${apiPath}`);
  if (!r.ok()) throw new Error(`${apiPath} -> ${r.status()}`);
  return (await r.json()) as T;
}

async function shot(page: Page, url: string, folder: string, name: string, opts: { full?: boolean; before?: (p: Page) => Promise<void> } = {}) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 180_000 });
  await page.waitForTimeout(600);
  if (opts.before) await opts.before(page);
  mkdirSync(path.join(OUT, folder), { recursive: true });
  await page.screenshot({ path: path.join(OUT, folder, `${name}.png`), fullPage: opts.full ?? false });
  console.log('✔', `${folder}/${name}.png`);
}

type Item = { id: string; title: string; status?: string };
type PageOf<T> = { items: T[] };

for (const scheme of ['light', 'dark'] as const) {
  const p = scheme === 'light' ? 'after' : 'dark';
  const anon = await session({ scheme });
  await shot(anon, `${WEB}/`, 'redesign', `${p}-landing`);
  if (scheme === 'light') await shot(anon, `${WEB}/login`, 'redesign', `${p}-sign-in`);
  await shot(anon, `${WEB}/internships`, 'redesign', `${p}-browse`);
  const devops = (await json<PageOf<Item>>(anon, '/internships?q=DevOps')).items[0];

  const student = await session({ email: 'student@ijb.test', scheme });
  await shot(student, `${WEB}/student`, 'redesign', `${p}-student-dashboard`);
  if (devops) await shot(student, `${WEB}/internships/${devops.id}`, 'redesign', `${p}-internship-detail`);
  if (scheme === 'light') await shot(student, `${WEB}/student/applications`, 'redesign', `${p}-my-applications`);
  const interview = (await json<PageOf<Item>>(student, '/me/applications?status=INTERVIEW')).items[0];
  if (interview) await shot(student, `${WEB}/student/applications/${interview.id}`, 'redesign', `${p}-application-timeline`);

  const recruiter = await session({ email: 'recruiter@ijb.test', scheme });
  await shot(recruiter, `${WEB}/recruiter`, 'redesign', `${p}-recruiter-dashboard`);
  if (scheme === 'light') {
    await shot(recruiter, `${WEB}/recruiter/internships/new`, 'redesign', `${p}-create-internship`);
    await shot(recruiter, `${WEB}/recruiter/applicants`, 'redesign', `${p}-applicants`);
    const shortlisted = (await json<PageOf<Item>>(recruiter, '/recruiter/applications?status=SHORTLISTED')).items[0];
    if (shortlisted) await shot(recruiter, `${WEB}/recruiter/applicants/${shortlisted.id}`, 'redesign', `${p}-applicant-detail`);
  }

  const officer = await session({ email: 'career@ijb.test', scheme });
  await shot(officer, `${WEB}/career-office`, 'redesign', `${p}-career-office-dashboard`);
  if (scheme === 'light') {
    const pending = (await json<PageOf<Item>>(officer, '/review/pending')).items.find((i) => /Frontend/.test(i.title));
    if (pending) await shot(officer, `${WEB}/career-office/review/${pending.id}`, 'redesign', `${p}-review-panel`);
  }

  const owner = await session({ email: 'owner@ijb.test', scheme });
  await shot(owner, `${WEB}/owner`, 'redesign', `${p}-owner-overview`);
  if (scheme === 'light') {
    await shot(owner, `${WEB}/owner/users`, 'redesign', `${p}-owner-users`);
    const phone = await session({ viewport: { width: 390, height: 844 } });
    await shot(phone, `${WEB}/internships`, 'redesign', `${p}-mobile-browse`);
  }
}

// ---- architecture: the API's own documentation ----------------------------------------------
const docs = await session();
await shot(docs, `${WEB}/api/docs`, 'architecture', 'api-docs-swagger', {
  before: async (p) => {
    await p.waitForSelector('.opblock-tag', { timeout: 60_000 });
  },
});

// ---- improvements ----------------------------------------------------------------------------
const student = await session({ email: 'student@ijb.test' });
await shot(student, `${WEB}/student`, 'improvements', 'command-palette', {
  before: async (p) => {
    const input = p.getByPlaceholder('Type a command or search internships…');
    for (let i = 0; i < 20 && !(await input.isVisible()); i++) {
      await p.keyboard.press('Control+k');
      await p.waitForTimeout(500);
    }
    await input.fill('app');
    await p.waitForTimeout(300);
  },
});
await shot(student, `${WEB}/student`, 'improvements', 'activity-feed', {
  before: async (p) => {
    await p.getByTestId('activity-bell').click();
    await p.waitForSelector('text=Recent activity >> visible=true');
    await p.waitForTimeout(800);
  },
});
await shot(student, `${WEB}/internships`, 'improvements', 'save-bookmark', {
  before: async (p) => {
    const btn = p.getByTestId('internship-card').first().getByTestId('save-internship');
    if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
    await p.waitForTimeout(1200);
  },
});
await shot(student, `${WEB}/student/saved`, 'improvements', 'saved-internships');
const recruiter = await session({ email: 'recruiter@ijb.test' });
await shot(recruiter, `${WEB}/recruiter/applicants`, 'improvements', 'csv-export');

await browser.close();
console.log('Done.');
