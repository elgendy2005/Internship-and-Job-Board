import { Application, AuditLog, Company, Internship, RateLimit, User } from '@ijb/api/database';
import {
  applyToInternship,
  getApplicationAsOwner,
  getCompanyApplication,
  getMyApplication,
  listAllApplications,
  listCompanyApplications,
  listMyApplications,
  myApplicationFor,
  RATE_LIMITS,
  updateApplicationStatus,
} from '@ijb/api/domain';
import { describe, expect, it } from 'vitest';
import { createUser, ctxFor, insertInternship, NOW, world } from '../support/fixtures';

const CV = 'https://drive.google.com/file/d/example-cv/view';
const MISSING_ID = '0123456789abcdef01234567';

async function setup() {
  const w = await world();
  const internship = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, title: 'Data Analyst Intern' });
  return { ...w, internship };
}

const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

describe('applying: side effects and guards (IJB-19, IJB-21)', () => {
  it('increments the posting application count and remembers the CV as the default', async () => {
    const s = await setup();
    await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    const other = await createUser('STUDENT');
    await applyToInternship(ctxFor(other), { internshipId: s.internship.id, cvUrl: 'https://example.com/other-cv.pdf' });
    expect((await Internship.findById(s.internship.id).lean())!.applicationCount).toBe(2);
    expect((await User.findById(s.student.id).lean())!.defaultCvUrl).toBe(CV);
    const audit = await AuditLog.findOne({ action: 'APPLICATION_SUBMITTED', actorId: s.student._id }).lean();
    expect(audit).toMatchObject({ summary: 'Applied to "Data Analyst Intern"', metadata: { internshipId: s.internship.id } });
  });

  it('rejects a malformed internship id as a validation error and an unknown id as not found', async () => {
    const s = await setup();
    await expect(applyToInternship(ctxFor(s.student), { internshipId: 'abc', cvUrl: CV })).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: { internshipId: expect.any(Array) },
    });
    await expect(applyToInternship(ctxFor(s.student), { internshipId: MISSING_ID, cvUrl: CV })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await Application.countDocuments()).toBe(0);
  });

  it('refuses anonymous and suspended students', async () => {
    const s = await setup();
    const suspended = await createUser('STUDENT', { status: 'SUSPENDED' });
    await expect(applyToInternship(ctxFor(null), { internshipId: s.internship.id, cvUrl: CV })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect(applyToInternship(ctxFor(suspended), { internshipId: s.internship.id, cvUrl: CV })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await Application.countDocuments()).toBe(0);
  });

  it('rate limits a student to 10 attempts per minute, per student, resetting with the next window', async () => {
    const s = await setup();
    const ctx = ctxFor(s.student);
    const input = { internshipId: s.internship.id, cvUrl: CV };
    await applyToInternship(ctx, input);
    for (let i = 1; i < RATE_LIMITS.apply.limit; i++) {
      await expect(applyToInternship(ctx, input)).rejects.toMatchObject({ code: 'CONFLICT' });
    }
    await expect(applyToInternship(ctx, input)).rejects.toMatchObject({ code: 'RATE_LIMITED' });

    // Another student is unaffected.
    const other = await createUser('STUDENT');
    await expect(applyToInternship(ctxFor(other), input)).resolves.toMatchObject({ status: 'APPLIED' });

    // The next one-minute window starts a fresh count.
    await expect(applyToInternship(ctxFor(s.student, at(1)), input)).rejects.toMatchObject({ code: 'CONFLICT' });
    const windows = await RateLimit.find({ key: { $regex: `^apply:${s.student.id}:` } }).lean();
    expect(windows.map((w) => w.count).sort((a, b) => a - b)).toEqual([1, 11]);
  });
});

describe('student application views (IJB-22)', () => {
  it('filters by status, paginates by 20 and counts every status', async () => {
    const s = await setup();
    const ids: string[] = [];
    for (let i = 0; i < 21; i++) {
      const p = await insertInternship({ companyId: s.company.id, careerOfficeId: s.office.id, createdBy: s.recruiter.id, title: `Posting number ${i}` });
      // Spread over several minutes so the apply rate limit is not hit.
      const app = await applyToInternship(ctxFor(s.student, at(i)), { internshipId: p.id, cvUrl: CV });
      ids.push(app.id);
    }
    await updateApplicationStatus(ctxFor(s.recruiter), { applicationId: ids[0]!, to: 'SHORTLISTED' });
    await updateApplicationStatus(ctxFor(s.recruiter), { applicationId: ids[1]!, to: 'REJECTED', note: 'Not a fit.' });

    const first = await listMyApplications(ctxFor(s.student));
    expect(first).toMatchObject({ total: 21, pageSize: 20, pageCount: 2 });
    expect(first.items[0]!.id).toBe(ids[20]); // newest first
    expect(first.counts).toMatchObject({ APPLIED: 19, SHORTLISTED: 1, REJECTED: 1, INTERVIEW: 0, OFFER: 0 });
    expect((await listMyApplications(ctxFor(s.student), { page: 2 })).items.map((a) => a.id)).toEqual([ids[0]]);

    const rejected = await listMyApplications(ctxFor(s.student), { status: 'REJECTED' });
    expect(rejected.items.map((a) => a.id)).toEqual([ids[1]]);
    expect(rejected.items[0]).toMatchObject({ latestNote: 'Not a fit.', allowedNext: [] });
    expect(rejected.counts.APPLIED).toBe(19); // counts ignore the filter
  });

  it('shows safe placeholders when the posting or company has been removed', async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    await Internship.deleteOne({ _id: s.internship._id });
    await Company.deleteOne({ _id: s.company._id });
    const seen = await getMyApplication(ctxFor(s.student), app.id);
    expect(seen.internship).toEqual({ id: '', title: 'Removed internship', deadlineDate: '', location: '' });
    expect(seen.company).toEqual({ id: '', name: 'Unknown company', logoUrl: null });
    expect(seen.allowedNext).toEqual(['SHORTLISTED', 'REJECTED']);
  });

  it('myApplicationFor reports the student own application and nothing for anyone else', async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    expect(await myApplicationFor(ctxFor(s.student), s.internship.id)).toEqual({ id: app.id, status: 'APPLIED' });
    expect(await myApplicationFor(ctxFor(s.student), MISSING_ID)).toBeNull();
    expect(await myApplicationFor(ctxFor(s.student), 'not-an-id')).toBeNull();
    expect(await myApplicationFor(ctxFor(await createUser('STUDENT')), s.internship.id)).toBeNull();
    expect(await myApplicationFor(ctxFor(s.recruiter), s.internship.id)).toBeNull();
    expect(await myApplicationFor(ctxFor(null), s.internship.id)).toBeNull();
  });
});

describe('recruiter applicant management (IJB-23, IJB-24)', () => {
  it('filters applicants by status and rejects a malformed internship filter', async () => {
    const s = await setup();
    const a = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    const other = await createUser('STUDENT');
    await applyToInternship(ctxFor(other), { internshipId: s.internship.id, cvUrl: CV });
    await updateApplicationStatus(ctxFor(s.recruiter), { applicationId: a.id, to: 'SHORTLISTED' });

    const shortlisted = await listCompanyApplications(ctxFor(s.recruiter), { status: 'SHORTLISTED' });
    expect(shortlisted.items.map((x) => x.student?.id)).toEqual([s.student.id]);
    expect((await listCompanyApplications(ctxFor(s.recruiter), { status: 'APPLIED' })).total).toBe(1);
    await expect(listCompanyApplications(ctxFor(s.recruiter), { internshipId: 'garbage' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(listCompanyApplications(ctxFor(s.student))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('records the status change in the audit log with the note', async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    const updated = await updateApplicationStatus(ctxFor(s.recruiter), { applicationId: app.id, to: 'SHORTLISTED', note: '  Strong SQL.  ' });
    expect(updated.history.at(-1)).toMatchObject({ from: 'APPLIED', to: 'SHORTLISTED', changedByRole: 'RECRUITER', note: 'Strong SQL.' });
    expect(updated.student).toEqual({ id: s.student.id, name: s.student.name, university: null }); // never the email
    const audit = await AuditLog.findOne({ action: 'APPLICATION_STATUS_CHANGED' }).lean();
    expect(audit).toMatchObject({
      targetId: app.id,
      summary: 'Application moved APPLIED -> SHORTLISTED',
      metadata: { from: 'APPLIED', to: 'SHORTLISTED', note: 'Strong SQL.' },
    });
  });

  it('rejects unknown applications, unknown statuses and a suspended company', async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    await expect(updateApplicationStatus(ctxFor(s.recruiter), { applicationId: MISSING_ID, to: 'SHORTLISTED' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(updateApplicationStatus(ctxFor(s.recruiter), { applicationId: app.id, to: 'HIRED' })).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: { to: expect.any(Array) },
    });
    await expect(getCompanyApplication(ctxFor(s.recruiter), MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await Company.updateOne({ _id: s.company._id }, { $set: { status: 'INACTIVE' } });
    await expect(updateApplicationStatus(ctxFor(s.recruiter), { applicationId: app.id, to: 'SHORTLISTED' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect((await Application.findById(app.id).lean())!.status).toBe('APPLIED');
    expect(await AuditLog.countDocuments({ action: 'APPLICATION_STATUS_CHANGED' })).toBe(0);
  });
});

describe('owner oversight of all applications', () => {
  async function ownerWorld() {
    const s = await setup();
    const other = await world();
    const otherPosting = await insertInternship({ companyId: other.company.id, careerOfficeId: other.office.id, createdBy: other.recruiter.id, title: 'Other company posting' });
    const amira = await createUser('STUDENT', { email: 'amira.hassan@uni.test' });
    await User.updateOne({ _id: amira._id }, { $set: { name: 'Amira Hassan' } });
    const a1 = await applyToInternship(ctxFor(amira), { internshipId: s.internship.id, cvUrl: CV });
    const a2 = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    const a3 = await applyToInternship(ctxFor(s.student), { internshipId: otherPosting.id, cvUrl: CV });
    await updateApplicationStatus(ctxFor(s.recruiter), { applicationId: a2.id, to: 'SHORTLISTED' });
    return { ...s, other, otherPosting, amira, a1, a2, a3 };
  }

  it('lists all applications with company, internship, status and student filters', async () => {
    const o = await ownerWorld();
    const ctx = ctxFor(o.owner);

    const all = await listAllApplications(ctx);
    expect(all.total).toBe(3);
    expect(all.items.find((a) => a.id === o.a1.id)?.student).toEqual({ id: o.amira.id, name: 'Amira Hassan', university: null, email: 'amira.hassan@uni.test' });

    expect((await listAllApplications(ctx, { companyId: o.other.company.id })).items.map((a) => a.id)).toEqual([o.a3.id]);
    expect((await listAllApplications(ctx, { internshipId: o.internship.id })).total).toBe(2);
    expect((await listAllApplications(ctx, { status: 'SHORTLISTED' })).items.map((a) => a.id)).toEqual([o.a2.id]);
    expect((await listAllApplications(ctx, { student: 'amira' })).items.map((a) => a.id)).toEqual([o.a1.id]);
    expect((await listAllApplications(ctx, { student: 'HASSAN@UNI' })).items.map((a) => a.id)).toEqual([o.a1.id]);
    expect((await listAllApplications(ctx, { student: 'nobody-matches' })).total).toBe(0);
    expect((await listAllApplications(ctx, { student: '.*' })).total).toBe(0); // regex is escaped
  });

  it('ignores malformed id and status filters instead of failing', async () => {
    const o = await ownerWorld();
    const ctx = ctxFor(o.owner);
    expect((await listAllApplications(ctx, { companyId: 'bad', internshipId: '{"$ne":null}', status: 'HIRED' as never })).total).toBe(3);
  });

  it('is owner-only', async () => {
    const o = await ownerWorld();
    for (const u of [o.recruiter, o.officer, o.student]) {
      await expect(listAllApplications(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(getApplicationAsOwner(ctxFor(u), o.a1.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
  });

  it('opens a single application with the student email, and reports missing ones', async () => {
    const o = await ownerWorld();
    const ctx = ctxFor(o.owner);
    const one = await getApplicationAsOwner(ctx, o.a2.id);
    expect(one).toMatchObject({ id: o.a2.id, status: 'SHORTLISTED', student: { id: o.student.id, email: o.student.email } });
    expect(one.history.map((h) => h.to)).toEqual(['APPLIED', 'SHORTLISTED']);
    await expect(getApplicationAsOwner(ctx, MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getApplicationAsOwner(ctx, 'nope')).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
