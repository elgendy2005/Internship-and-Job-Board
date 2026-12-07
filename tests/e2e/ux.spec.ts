import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * v0.3 experience checks: light/dark theme, the ⌘K command palette, saved internships and an
 * automated accessibility scan (axe, WCAG 2 A/AA rules) of key pages in both themes.
 * Runs after journey.spec.ts (one worker, file order), which creates the approved posting.
 */

async function signIn(browser: Browser, email: string, name: string, colorScheme: 'light' | 'dark' = 'light'): Promise<Page> {
  const context = await browser.newContext({ colorScheme });
  const page = await context.newPage();
  await page.goto('/login');
  if (!(await page.locator('#test-email').isVisible())) await page.locator('summary').click();
  await page.locator('#test-email').fill(email);
  await page.locator('#test-name').fill(name);
  await page.locator('[data-testid=test-login-form] button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  return page;
}

async function seriousViolations(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(' ')}`);
}

test.describe.serial('experience', () => {
  test('the theme switch applies dark mode and remembers it', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.getByTestId('theme-dark').first().click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByTestId('theme-light').first().click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });

  test('⌘K opens the command palette and navigates', async ({ browser }) => {
    const student = await signIn(browser, 'student.e2e@ijb.test', 'E2E Student');
    await student.waitForLoadState('networkidle');
    const input = student.getByPlaceholder('Type a command or search internships…');
    // In dev mode the shortcut listener attaches when hydration finishes; press until it opens.
    await expect(async () => {
      if (!(await input.isVisible())) await student.keyboard.press('Control+k');
      await expect(input).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 60_000 });
    await input.fill('my applications');
    await student.keyboard.press('Enter');
    await expect(student).toHaveURL(/\/student\/applications$/);
  });

  test('a student saves an internship and finds it on the Saved page', async ({ browser }) => {
    const student = await signIn(browser, 'student.e2e@ijb.test', 'E2E Student');
    await student.goto('/internships');
    await student.waitForLoadState('networkidle');
    const save = student.getByTestId('internship-card').first().getByTestId('save-internship');
    await expect(async () => {
      if ((await save.getAttribute('aria-pressed')) !== 'true') await save.click();
      await expect(save).toHaveAttribute('aria-pressed', 'true', { timeout: 3_000 });
    }).toPass({ timeout: 60_000 });
    await student.waitForLoadState('networkidle');
    await student.goto('/student/saved');
    await expect(student.getByTestId('saved-list').getByTestId('internship-card')).toHaveCount(1);
  });

  test('signing out from the account menu ends the session', async ({ browser }) => {
    const student = await signIn(browser, 'student.e2e@ijb.test', 'E2E Student');
    await student.waitForLoadState('networkidle');
    await student.getByRole('button', { name: 'Account menu' }).click();
    await student.getByTestId('sign-out').click();
    await expect(student).toHaveURL(/\/$/);
    expect((await student.context().cookies()).some((c) => c.name === 'ijb_session')).toBe(false);
    await student.goto('/student');
    await expect(student).toHaveURL(/\/login/);
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`public pages have no serious accessibility violations (${scheme})`, async ({ browser }) => {
      const page = await (await browser.newContext({ colorScheme: scheme, reducedMotion: 'reduce' })).newPage();
      for (const path of ['/', '/internships', '/login']) {
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        expect(await seriousViolations(page), `${path} (${scheme})`).toEqual([]);
      }
    });

    test(`signed-in dashboards have no serious accessibility violations (${scheme})`, async ({ browser }) => {
      const student = await signIn(browser, 'student.e2e@ijb.test', 'E2E Student', scheme);
      await student.emulateMedia({ reducedMotion: 'reduce' });
      for (const path of ['/student', '/student/applications', '/student/saved']) {
        await student.goto(path);
        await student.waitForLoadState('networkidle');
        expect(await seriousViolations(student), `${path} (${scheme})`).toEqual([]);
      }
    });
  }
});
