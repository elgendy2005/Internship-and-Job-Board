import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * The full hiring journey from the project brief, driven through the real UI:
 *  1. Student signs in            6. Duplicate application is rejected
 *  2. Recruiter creates posting   7. Recruiter views the applicant
 *  3. Career Office approves      8. Recruiter shortlists
 *  4. Student discovers it        9. Recruiter moves to interview
 *  5. Student applies            10. Recruiter issues an offer
 *
 * Sign-in uses the development-only test provider (Google OAuth cannot be automated);
 * roles still come from the same trusted server-side rules.
 */

const TITLE = `Robotics Software Intern ${Date.now().toString(36)}`;
const CV = 'https://example.com/cv/e2e-student.pdf';

/** Wait until client components are hydrated (dev mode compiles chunks on first visit). */
async function settled(page: Page) {
  await page.waitForLoadState('networkidle');
}

async function signIn(browser: Browser, email: string, name: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/login');
  const emailInput = page.locator('#test-email');
  if (!(await emailInput.isVisible())) await page.locator('summary').click();
  await emailInput.fill(email);
  await page.locator('#test-name').fill(name);
  await page.locator('[data-testid=test-login-form] button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  return page;
}

function plusDaysISO(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

test.describe.serial('internship hiring journey', () => {
  let student: Page;
  let recruiter: Page;
  let officer: Page;
  let internshipUrl = '';

  test('1. a student signs in and lands on the student dashboard', async ({ browser }) => {
    student = await signIn(browser, 'student.e2e@ijb.test', 'E2E Student');
    await expect(student).toHaveURL(/\/student$/);
    await expect(student.getByRole('heading', { name: /Welcome back, E2E/ })).toBeVisible();
  });

  test('the student cannot open recruiter or owner areas', async () => {
    await student.goto('/owner');
    await expect(student).toHaveURL(/\/student\?denied=1/);
    await student.goto('/recruiter/internships/new');
    await expect(student).toHaveURL(/\/student\?denied=1/);
  });

  test('2. a recruiter creates an internship, which starts as Pending', async ({ browser }) => {
    recruiter = await signIn(browser, 'recruiter.e2e@ijb.test', 'E2E Recruiter');
    await expect(recruiter).toHaveURL(/\/recruiter$/);
    await recruiter.goto('/recruiter/internships/new');
    await settled(recruiter);

    // Server-side validation: submitting an empty form shows field errors and creates nothing.
    await recruiter.getByTestId('submit-internship').click();
    await expect(recruiter.getByText('Title must be at least 5 characters.')).toBeVisible();

    await recruiter.locator('#title').fill(TITLE);
    await recruiter.locator('#description').fill('Program and test motion-planning software for warehouse robots with our autonomy team.');
    await recruiter.locator('#location').fill('Cairo, Egypt');
    await recruiter.locator('#workArrangement').selectOption('HYBRID');
    await recruiter.locator('#type').selectOption('SUMMER');
    await recruiter.locator('#durationWeeks').fill('10');
    await recruiter.locator('#positions').fill('2');
    await recruiter.locator('#skillsText').fill('Python, ROS, C++');
    await recruiter.locator('#qualificationsText').fill('Robotics or computer engineering student');
    await recruiter.locator('#deadlineDate').fill(plusDaysISO(20));
    await recruiter.locator('#careerOfficeId').selectOption({ label: 'E2E Career Center (E2E University)' });
    await recruiter.getByTestId('submit-internship').click();

    await expect(recruiter).toHaveURL(/\/recruiter\/internships\/[a-f0-9]{24}$/);
    await expect(recruiter.getByRole('heading', { level: 1, name: new RegExp(TITLE) })).toBeVisible();
    await expect(recruiter.locator('[data-status=PENDING]').first()).toBeVisible();

    // Pending postings are invisible to students.
    await student.goto(`/internships?q=${encodeURIComponent('Robotics')}`);
    await expect(student.getByText(TITLE)).toHaveCount(0);
  });

  test('3. the Career Office approves the posting', async ({ browser }) => {
    officer = await signIn(browser, 'career.e2e@ijb.test', 'E2E Officer');
    await officer.goto('/career-office/pending');
    await officer.getByRole('link', { name: TITLE }).click();
    await expect(officer.getByTestId('review-panel')).toBeVisible();
    await officer.getByTestId('approve').click();
    await officer.getByRole('alertdialog').getByRole('button', { name: 'Approve' }).click();
    await expect(officer).toHaveURL(/\/career-office\/pending$/);
    await officer.goto('/career-office/history');
    await expect(officer.getByRole('link', { name: TITLE })).toBeVisible();
  });

  test('4. the student discovers the approved internship by search', async () => {
    await student.goto('/internships');
    await student.locator('#q').fill('Robotics');
    await student.getByRole('button', { name: 'Apply filters' }).click();
    const card = student.getByTestId('internship-card').filter({ hasText: TITLE });
    await expect(card).toBeVisible();
    await card.click();
    await expect(student.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();
    internshipUrl = student.url();
  });

  test('5 + 6. the student applies once; a second submission is rejected by the server', async ({ browser }) => {
    // Open a second tab on the same page BEFORE applying, to race a duplicate submission.
    const secondTab = await student.context().newPage();
    await secondTab.goto(internshipUrl, { waitUntil: 'networkidle' });
    await expect(secondTab.getByTestId('apply-form')).toBeVisible();
    await student.goto(internshipUrl, { waitUntil: 'networkidle' }); // ensure the form is hydrated

    // Client-side validation of an unsafe link.
    await student.locator('#cvUrl').fill('http://insecure.example.com/cv.pdf');
    await student.getByRole('button', { name: 'Submit application' }).click();
    await expect(student.getByText('Only secure https:// links are accepted.')).toBeVisible();

    await student.locator('#cvUrl').fill(CV);
    await student.getByRole('button', { name: 'Submit application' }).click();
    // Either the inline confirmation or, once the page revalidates, the server-rendered "already applied" panel.
    await expect(student.getByTestId('apply-success').or(student.getByTestId('already-applied'))).toBeVisible();

    await secondTab.locator('#cvUrl').fill(CV);
    await secondTab.getByRole('button', { name: 'Submit application' }).click();
    await expect(secondTab.getByText('You have already applied to this internship.').first()).toBeVisible();
    await secondTab.close();

    await student.goto(internshipUrl);
    await expect(student.getByTestId('already-applied')).toBeVisible();
    await student.goto('/student/applications');
    await expect(student.getByTestId('my-applications').getByRole('row')).toHaveCount(2); // header + 1
    void browser;
  });

  test('7. the recruiter sees the applicant with the CV link', async () => {
    await recruiter.goto('/recruiter/applicants');
    await expect(recruiter.getByTestId('applicants-table')).toContainText('E2E Student');
    await settled(recruiter);
    await recruiter.getByRole('link', { name: 'E2E Student' }).click();
    await recruiter.waitForURL(/\/recruiter\/applicants\/[a-f0-9]{24}$/, { timeout: 120_000 });
    await settled(recruiter);
    await expect(recruiter.getByTestId('cv-link')).toHaveAttribute('href', CV);
    await expect(recruiter.locator('[data-status=APPLIED]').first()).toBeVisible();
  });

  test('8–10. the recruiter moves the application to Shortlisted, Interview and Offer', async () => {
    await recruiter.getByTestId('move-SHORTLISTED').click();
    await expect(recruiter.locator('[data-status=SHORTLISTED]').first()).toBeVisible();

    await recruiter.locator('#note').fill('Interview on Monday at 10:00.');
    await recruiter.getByTestId('move-INTERVIEW').click();
    await expect(recruiter.locator('[data-status=INTERVIEW]').first()).toBeVisible();

    await recruiter.getByTestId('move-OFFER').click();
    await expect(recruiter.getByTestId('status-final')).toBeVisible();
    await expect(recruiter.locator('[data-status=OFFER]').first()).toBeVisible();
  });

  test('the student sees every status change and the recruiter note', async () => {
    await student.goto('/student/applications');
    await settled(student);
    await student.getByRole('link', { name: TITLE }).click();
    await student.waitForURL(/\/student\/applications\/[a-f0-9]{24}$/, { timeout: 120_000 });
    await expect(student.locator('[data-status=OFFER]').first()).toBeVisible();
    const history = student.getByTestId('status-history');
    await expect(history).toContainText('Applied → Shortlisted');
    await expect(history).toContainText('Shortlisted → Interview');
    await expect(history).toContainText('Interview → Offer');
    await expect(history).toContainText('Interview on Monday at 10:00.');
  });

  test('the owner sees the activity in the audit log', async ({ browser }) => {
    const owner = await signIn(browser, 'owner.e2e@ijb.test', 'E2E Owner');
    await expect(owner).toHaveURL(/\/owner$/);
    await owner.goto('/owner/audit');
    const audit = owner.getByTestId('audit-table');
    await expect(audit).toContainText('INTERNSHIP_APPROVED');
    await expect(audit).toContainText('APPLICATION_STATUS_CHANGED');
    await expect(audit).toContainText('OWNER_BOOTSTRAPPED');
  });
});
