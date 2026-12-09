import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The Development Journey as one continuous scroll story (the journey app on its own port, reading
 * chapters from the isolated API). Checks that every act renders, that the interactive explanations
 * really run the shared rule functions, that the guide can be switched off and on, and an axe scan.
 */
const JOURNEY = `http://localhost:${process.env.E2E_JOURNEY_PORT ?? '3101'}`;
const ACTS = ['start', 'problem', 'scope', 'rule', 'backlog', 'estimation', 'process', 'dod', 'architecture', 'build', 'quality', 'feedback', 'team', 'run', 'ai', 'lessons'];

async function seriousViolations(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  return result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
}

test.describe('development journey story', () => {
  test('renders every act, the progress index and the chapters from the API', async ({ page }) => {
    await page.goto(JOURNEY);
    for (const id of ACTS) await expect(page.locator(`#${id}`)).toHaveCount(1);
    await expect(page.getByTestId('story-index').getByRole('link')).toHaveCount(ACTS.length);
    await expect(page.getByTestId('chapter-timeline').getByTestId('chapter')).toHaveCount(15);
    await expect(page.locator('#chapter-team-contributions')).toContainText('Every member, one reviewed pull request at a time');
    for (const slug of ['ahmed-elgendy', 'ahmed-elbarazany', 'abdelaziz-amir', 'mohamed-alaa', 'mohamed-amr']) await expect(page.getByTestId(`member-${slug}`)).toBeVisible();
  });

  test('the deadline demo follows application_deadline.feature', async ({ page }) => {
    await page.goto(JOURNEY);
    const panel = page.locator('#rule').getByText(/IJB-21 · deadline/).locator('..');
    await panel.scrollIntoViewIfNeeded();
    await page.waitForTimeout(3500); // let the one-time sweep finish
    await panel.getByRole('button', { name: /after the deadline day has ended/ }).click();
    await expect(panel).toContainText('00:00:00');
    await expect(panel).toContainText('Applications for this internship are closed.');
    await panel.getByRole('button', { name: /last minute of the deadline day/ }).click();
    await expect(panel).toContainText('23:59:00');
    await expect(panel).toContainText('Application accepted');
  });

  test('the CV link and slug moments run the real shared functions', async ({ page }) => {
    await page.goto(JOURNEY);
    const cv = page.getByTestId('cv-link-try');
    await cv.scrollIntoViewIfNeeded();
    await cv.fill('http://example.com/cv.pdf');
    await expect(page.getByTestId('member-mohamed-alaa')).toContainText('Only secure https:// links are accepted.');
    await cv.fill('https://example.com/cv.pdf');
    await expect(page.getByTestId('member-mohamed-alaa')).toContainText('Accepted: this link would create the application.');
    await expect(page.getByTestId('member-mohamed-alaa').getByText('✓ exact match')).toHaveCount(7);

    const slug = page.getByTestId('slug-try');
    await slug.scrollIntoViewIfNeeded();
    await slug.fill('Nile شركة 2026');
    await expect(page.getByTestId('member-mohamed-amr')).toContainText('“nile-شركة-2026”');
    await expect(page.getByTestId('member-mohamed-amr')).toContainText('“nile-2026”');
  });

  test('the guide offers hints and can be switched off and on with G', async ({ page }) => {
    await page.goto(JOURNEY);
    await expect(page.getByTestId('guide-hint')).toBeVisible();
    await page.keyboard.press('g');
    await expect(page.getByTestId('guide-show')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('guide-show')).toBeVisible(); // the choice is remembered
    await page.keyboard.press('g');
    await expect(page.getByTestId('guide-avatar')).toBeVisible();
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`no serious accessibility violations (${theme})`, async ({ page }) => {
      await page.goto(JOURNEY);
      await page.getByTestId(`theme-${theme}`).click();
      await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*dark)/);
      // Reveal everything that animates in on scroll before scanning.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.reload();
      expect(await seriousViolations(page)).toEqual([]);
    });
  }
});
