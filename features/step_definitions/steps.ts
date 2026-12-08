import assert from 'node:assert/strict';
import { Given, Then, When } from '@cucumber/cucumber';
import { endOfDayInZone, type ApplicationStatus } from '@ijb/shared';
import { Application, CareerOffice, Company, Internship, User } from '@ijb/api/database';
import {
  applyToInternship,
  createInternship,
  getCompanyInternship,
  listCompanyApplications,
  makeContext,
  reviewInternship,
  searchInternships,
  signInWithIdentity,
  updateApplicationStatus,
  type Actor,
} from '@ijb/api/domain';
import type { IjbWorld } from '../support/world';

const TZ = 'Africa/Cairo';
let seq = 0;

async function makeUser(role: 'OWNER' | 'STUDENT' | 'RECRUITER' | 'CAREER_OFFICE', extra: Record<string, unknown> = {}) {
  seq++;
  return User.create({ email: `${role.toLowerCase()}${seq}@bdd.test`, emailVerified: true, name: `${role} ${seq}`, role, roleSource: 'ADMIN_GRANT', ...extra });
}

function actor(u: Awaited<ReturnType<typeof makeUser>>): Actor {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    status: u.status,
    companyId: u.companyId?.toString() ?? null,
    careerOfficeId: u.careerOfficeId?.toString() ?? null,
  };
}

async function ctxOf(world: IjbWorld, key: string, at = new Date('2026-12-07T10:00:00Z')) {
  const u = await User.findById(world.ids[key]);
  assert.ok(u, `no user ${key}`);
  return makeContext(actor(u), { now: at, timeZone: TZ });
}

async function capture(world: IjbWorld, fn: () => Promise<unknown>) {
  world.lastError = null;
  try {
    world.lastResult = await fn();
  } catch (e) {
        const err = e as { code?: string; message: string; fieldErrors?: Record<string, string[]> };
    world.lastError = { code: err.code, message: err.message, fieldErrors: err.fieldErrors };
  }
}

async function baseWorld(world: IjbWorld) {
  if (world.ids.company) return;
  const owner = await makeUser('OWNER');
  const office = await CareerOffice.create({ name: 'BDD Career Office', university: 'BDD University', contactEmail: 'office@bdd.test', createdBy: owner._id });
  const company = await Company.create({ name: 'BDD Company', slug: `bdd-company-${seq}`, industry: 'Software', contactEmail: 'c@bdd.test', createdBy: owner._id });
  const recruiter = await makeUser('RECRUITER', { companyId: company._id });
  const officer = await makeUser('CAREER_OFFICE', { careerOfficeId: office._id });
  Object.assign(world.ids, { owner: owner.id, office: office.id, company: company.id, recruiter: recruiter.id, officer: officer.id });
}

// --- Internships & applications ------------------------------------------------------------

Given('an approved internship whose deadline is {string} in the {string} timezone', async function (this: IjbWorld, date: string, tz: string) {
  await baseWorld(this);
  const i = await Internship.create({
    companyId: this.ids.company,
    careerOfficeId: this.ids.office,
    createdBy: this.ids.recruiter,
    title: 'BDD Internship',
    description: 'An internship used by the BDD scenarios to check business rules.',
    location: 'Cairo',
    workArrangement: 'REMOTE',
    type: 'SUMMER',
    skills: ['Testing'],
    qualifications: ['Student'],
    durationWeeks: 8,
    positions: 1,
    deadlineDate: date,
    deadlineAt: endOfDayInZone(date, tz),
    status: 'APPROVED',
  });
  this.ids.internship = i.id;
});

Given('a second approved internship whose deadline is {string}', async function (this: IjbWorld, date: string) {
  const i = await Internship.create({
    companyId: this.ids.company,
    careerOfficeId: this.ids.office,
    createdBy: this.ids.recruiter,
    title: 'Second BDD Internship',
    description: 'A second internship used to check that a student can apply to more than one posting.',
    location: 'Cairo',
    workArrangement: 'REMOTE',
    type: 'SUMMER',
    skills: ['Testing'],
    qualifications: ['Student'],
    durationWeeks: 8,
    positions: 1,
    deadlineDate: date,
    deadlineAt: endOfDayInZone(date, TZ),
    status: 'APPROVED',
  });
  this.ids.internship = i.id;
});

Given('a signed-in student', async function (this: IjbWorld) {
  this.ids.student = (await makeUser('STUDENT')).id;
});

Given('the student has already applied to the internship', async function (this: IjbWorld) {
  await applyToInternship(await ctxOf(this, 'student'), { internshipId: this.ids.internship, cvUrl: 'https://example.com/cv.pdf' });
});

When('the student applies with CV link {string} at {string}', async function (this: IjbWorld, cvUrl: string, at: string) {
  const ctx = await ctxOf(this, 'student', new Date(at));
  await capture(this, () => applyToInternship(ctx, { internshipId: this.ids.internship, cvUrl }));
});

Then('the application is created with status {string}', function (this: IjbWorld, status: string) {
  assert.equal(this.lastError, null, this.lastError?.message);
  assert.equal((this.lastResult as { status: string }).status, status);
});

Then('the application is rejected with {string}', function (this: IjbWorld, message: string) {
  assert.ok(this.lastError, 'expected the application to be rejected');
  assert.equal(this.lastError.message, message);
});

Then('the CV link error is {string}', function (this: IjbWorld, reason: string) {
  assert.ok(this.lastError, 'expected the application to be rejected');
  assert.deepEqual(this.lastError.fieldErrors?.cvUrl, [reason]);
});

Then('no application exists for that student', async function (this: IjbWorld) {
  assert.equal(await Application.countDocuments({ studentId: this.ids.student }), 0);
});

Then('exactly {int} application exists for that student and internship', async function (this: IjbWorld, n: number) {
  assert.equal(await Application.countDocuments({ studentId: this.ids.student, internshipId: this.ids.internship }), n);
});

Then('the student has {int} applications in total', async function (this: IjbWorld, n: number) {
  assert.equal(await Application.countDocuments({ studentId: this.ids.student }), n);
});

// --- Status transitions --------------------------------------------------------------------

Given('an application currently in status {string}', async function (this: IjbWorld, status: ApplicationStatus) {
  await baseWorld(this);
  const internship = await Internship.create({
    companyId: this.ids.company,
    careerOfficeId: this.ids.office,
    createdBy: this.ids.recruiter,
    title: 'Workflow Internship',
    description: 'An internship used to check the application status workflow.',
    location: 'Remote',
    workArrangement: 'REMOTE',
    type: 'SUMMER',
    skills: ['Testing'],
    qualifications: ['Student'],
    durationWeeks: 8,
    positions: 1,
    deadlineDate: '2027-01-31',
    deadlineAt: endOfDayInZone('2027-01-31', TZ),
    status: 'APPROVED',
  });
  const student = await makeUser('STUDENT');
  const app = await Application.create({
    studentId: student._id,
    internshipId: internship._id,
    companyId: this.ids.company,
    cvUrl: 'https://example.com/cv.pdf',
    status,
    statusHistory: [{ from: null, to: status, changedBy: student._id, changedByRole: 'STUDENT' }],
  });
  Object.assign(this.ids, { internship: internship.id, application: app.id, student: student.id });
});

When('the recruiter of the company changes its status to {string}', async function (this: IjbWorld, to: string) {
  const ctx = await ctxOf(this, 'recruiter');
  await capture(this, () => updateApplicationStatus(ctx, { applicationId: this.ids.application, to }));
});

Then('the change is {word}', function (this: IjbWorld, result: string) {
  if (result === 'accepted') assert.equal(this.lastError, null, this.lastError?.message);
  else assert.ok(this.lastError, 'expected the change to be rejected');
});

Then('the application status is {string}', async function (this: IjbWorld, status: string) {
  assert.equal((await Application.findById(this.ids.application))!.status, status);
});

// --- Approval & visibility -----------------------------------------------------------------

Given('a recruiter has submitted the internship {string}', async function (this: IjbWorld, title: string) {
  await baseWorld(this);
  const view = await createInternship(await ctxOf(this, 'recruiter'), {
    title,
    description: 'Design firmware for low-power sensors together with the hardware team.',
    location: 'Cairo, Egypt',
    workArrangement: 'ON_SITE',
    type: 'SUMMER',
    skills: ['C', 'Embedded'],
    qualifications: ['Electronics or computer engineering student'],
    durationWeeks: 10,
    positions: 2,
    deadlineDate: '2027-01-31',
    careerOfficeId: this.ids.office,
  });
  this.ids[title] = view.id;
});

When('the Career Office approves {string}', async function (this: IjbWorld, title: string) {
  await capture(this, async () => reviewInternship(await ctxOf(this, 'officer'), { internshipId: this.ids[title], decision: 'APPROVE' }));
});

When('the Career Office rejects {string} with reason {string}', async function (this: IjbWorld, title: string, reason: string) {
  await capture(this, async () => reviewInternship(await ctxOf(this, 'officer'), { internshipId: this.ids[title], decision: 'REJECT', reason }));
});

Then('students can find {string}', async function (this: IjbWorld, title: string) {
  const r = await searchInternships({}, new Date('2026-12-07T10:00:00Z'));
  assert.ok(r.items.some((i) => i.title === title), `${title} should be visible`);
});

Then('students cannot find {string}', async function (this: IjbWorld, title: string) {
  const r = await searchInternships({}, new Date('2026-12-07T10:00:00Z'));
  assert.ok(!r.items.some((i) => i.title === title), `${title} should be hidden`);
});

Then('the review is refused', function (this: IjbWorld) {
  assert.ok(this.lastError, 'expected the review to be refused');
  assert.equal(this.lastError.code, 'VALIDATION');
});

Then('{string} is still pending', async function (this: IjbWorld, title: string) {
  assert.equal((await Internship.findById(this.ids[title]))!.status, 'PENDING');
});

Then('the recruiter sees the rejection reason {string}', async function (this: IjbWorld, reason: string) {
  const view = await getCompanyInternship(await ctxOf(this, 'recruiter'), this.ids['Embedded Systems Intern']!);
  assert.equal(view.status, 'REJECTED');
  assert.equal(view.rejectionReason, reason);
});

// --- Access control ------------------------------------------------------------------------

Given('a recruiter from a different company', async function (this: IjbWorld) {
  const other = await Company.create({ name: 'Other Co', slug: `other-co-${seq}`, industry: 'Retail', contactEmail: 'o@bdd.test', createdBy: this.ids.owner });
  this.ids.otherRecruiter = (await makeUser('RECRUITER', { companyId: other._id })).id;
});

When('that recruiter lists applicants for the internship', async function (this: IjbWorld) {
  const ctx = await ctxOf(this, 'otherRecruiter');
  await capture(this, () => listCompanyApplications(ctx, { internshipId: this.ids.internship }));
});

Then('the request fails with {string}', function (this: IjbWorld, code: string) {
  assert.ok(this.lastError, 'expected the request to fail');
  assert.equal(this.lastError.code, code);
});

Given('the company {string} authorizes the email {string}', async function (this: IjbWorld, name: string, email: string) {
  const owner = await makeUser('OWNER');
  await Company.create({ name, slug: `c-${seq}`, industry: 'Robotics', contactEmail: 'x@bdd.test', createdBy: owner._id, authorizedEmails: [{ email, addedBy: owner._id }] });
});

When('someone signs in with Google as {string} without a verified email', async function (this: IjbWorld, email: string) {
  const r = await signInWithIdentity({ provider: 'google', providerAccountId: `sub-${email}`, email, emailVerified: false, name: 'Someone', image: null, hostedDomain: null });
  this.signedInRole = r.ok ? r.role : null;
});

When('someone signs in with Google as {string} with a verified email', async function (this: IjbWorld, email: string) {
  const r = await signInWithIdentity({ provider: 'google', providerAccountId: `sub-${email}`, email, emailVerified: true, name: 'Someone', image: null, hostedDomain: null });
  this.signedInRole = r.ok ? r.role : null;
});

Then('they are signed in with the role {string}', function (this: IjbWorld, role: string) {
  assert.equal(this.signedInRole, role);
});
