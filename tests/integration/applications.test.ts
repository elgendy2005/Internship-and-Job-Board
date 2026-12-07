import { Application, AuditLog } from '@ijb/api/database';
import {
  applyToInternship,
  DEADLINE_CLOSED_MESSAGE,
  DUPLICATE_APPLICATION_MESSAGE,
  getCompanyApplication,
  getMyApplication,
  listCompanyApplications,
  listMyApplications,
  setInternshipOpen,
  updateApplicationStatus,
} from '@ijb/api/domain';
import { describe, expect, it } from 'vitest';
import { createCompany, createUser, ctxFor, insertInternship, NOW, world } from '../support/fixtures';

const CV = 'https://drive.google.com/file/d/example-cv/view';

async function setup(deadlineDate = '2027-01-31') {
  const w = await world();
  const internship = await insertInternship({
    companyId: w.company.id,
    careerOfficeId: w.office.id,
    createdBy: w.recruiter.id,
    deadlineDate,
  });
  return { ...w, internship };
}

describe('apply with a CV link (IJB-19)', () => {
  it('creates an APPLIED application recording student, internship, CV and date', async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    expect(app).toMatchObject({ status: 'APPLIED', cvUrl: CV, internship: { id: s.internship.id } });
    const doc = (await Application.findById(app.id))!;
    expect(String(doc.studentId)).toBe(s.student.id);
    expect(doc.appliedAt.toISOString()).toBe(NOW.toISOString());
    expect(doc.statusHistory).toHaveLength(1);
    expect(await AuditLog.countDocuments({ action: 'APPLICATION_SUBMITTED' })).toBe(1);
  });

  it.each(['', 'not a url', 'http://example.com/cv.pdf', 'javascript:alert(1)', 'https://127.0.0.1/cv'])(
    'rejects an invalid or unsafe CV link %j and saves nothing',
    async (cvUrl) => {
      const s = await setup();
      await expect(applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl })).rejects.toMatchObject({ code: 'VALIDATION' });
      expect(await Application.countDocuments()).toBe(0);
    },
  );

  it('cannot apply to pending, rejected or suspended-company postings', async () => {
    const s = await setup();
    const pending = await insertInternship({ companyId: s.company.id, careerOfficeId: s.office.id, createdBy: s.recruiter.id, status: 'PENDING' });
    const hidden = await createCompany('Hidden', 'INACTIVE');
    const ofHidden = await insertInternship({ companyId: hidden.id, careerOfficeId: s.office.id, createdBy: s.recruiter.id });
    for (const id of [pending.id, ofHidden.id]) {
      await expect(applyToInternship(ctxFor(s.student), { internshipId: id, cvUrl: CV })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
  });

  it('only students can apply', async () => {
    const s = await setup();
    for (const u of [s.recruiter, s.officer, s.owner]) {
      await expect(applyToInternship(ctxFor(u), { internshipId: s.internship.id, cvUrl: CV })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
  });
});

describe('prevent duplicate applications (IJB-20)', () => {
  it('rejects a second application with a clear message and keeps exactly one record', async () => {
    const s = await setup();
    await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    await expect(applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: DUPLICATE_APPLICATION_MESSAGE,
    });
    expect(await Application.countDocuments({ studentId: s.student._id, internshipId: s.internship._id })).toBe(1);
  });

  it('holds under concurrent submissions thanks to the unique compound index', async () => {
    const s = await setup();
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await Application.countDocuments()).toBe(1);
  });

  it('still allows applying to a different internship', async () => {
    const s = await setup();
    const other = await insertInternship({ companyId: s.company.id, careerOfficeId: s.office.id, createdBy: s.recruiter.id, title: 'Another internship' });
    await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    await expect(applyToInternship(ctxFor(s.student), { internshipId: other.id, cvUrl: CV })).resolves.toMatchObject({ status: 'APPLIED' });
  });

  it('declares the compound unique index in MongoDB', async () => {
    const indexes = await Application.collection.indexes();
    expect(indexes.find((i) => i.name === 'one_application_per_student')).toMatchObject({ key: { studentId: 1, internshipId: 1 }, unique: true });
  });
});

describe('enforce the application deadline (IJB-21)', () => {
  it('accepts applications until 23:59:59 on the deadline day (platform timezone)', async () => {
    const s = await setup('2027-01-15');
    const lastSecond = new Date('2027-01-15T21:59:59.000Z'); // 23:59:59 in Cairo
    await expect(applyToInternship(ctxFor(s.student, lastSecond), { internshipId: s.internship.id, cvUrl: CV })).resolves.toMatchObject({ status: 'APPLIED' });
  });

  it('rejects applications after the deadline and creates nothing', async () => {
    const s = await setup('2027-01-15');
    const justAfter = new Date('2027-01-15T22:00:00.000Z');
    await expect(applyToInternship(ctxFor(s.student, justAfter), { internshipId: s.internship.id, cvUrl: CV })).rejects.toMatchObject({
      message: DEADLINE_CLOSED_MESSAGE,
    });
    expect(await Application.countDocuments()).toBe(0);
  });

  it('rejects applications when the recruiter closed the posting early', async () => {
    const s = await setup();
    await setInternshipOpen(ctxFor(s.recruiter), s.internship.id, false);
    await expect(applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV })).rejects.toMatchObject({ message: DEADLINE_CLOSED_MESSAGE });
  });
});

describe('track applications and manage applicants (IJB-22, IJB-23)', () => {
  it("students see only their own applications; other students' ids are not found", async () => {
    const s = await setup();
    const mine = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    const other = await createUser('STUDENT');
    await applyToInternship(ctxFor(other), { internshipId: s.internship.id, cvUrl: CV });

    const list = await listMyApplications(ctxFor(s.student));
    expect(list.items.map((a) => a.id)).toEqual([mine.id]);
    expect(list.counts.APPLIED).toBe(1);
    expect(list.items[0]!.student).toBeUndefined(); // no personal data echoed
    await expect(getMyApplication(ctxFor(other), mine.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('recruiters see applicants of their own company only, without student emails', async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    const list = await listCompanyApplications(ctxFor(s.recruiter), { internshipId: s.internship.id });
    expect(list.items).toHaveLength(1);
    expect(list.items[0]!.student).toEqual({ id: s.student.id, name: s.student.name, university: null });

    const otherCompany = await createCompany();
    const otherRecruiter = await createUser('RECRUITER', { companyId: otherCompany._id.toString() });
    expect((await listCompanyApplications(ctxFor(otherRecruiter))).total).toBe(0);
    await expect(listCompanyApplications(ctxFor(otherRecruiter), { internshipId: s.internship.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getCompanyApplication(ctxFor(otherRecruiter), app.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('update and validate application status (IJB-24, IJB-25)', () => {
  it('walks APPLIED -> SHORTLISTED -> INTERVIEW -> OFFER with full history visible to the student', async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    const r = ctxFor(s.recruiter);
    await updateApplicationStatus(r, { applicationId: app.id, to: 'SHORTLISTED' });
    await updateApplicationStatus(r, { applicationId: app.id, to: 'INTERVIEW', note: 'Interview on Monday at 10:00.' });
    const offer = await updateApplicationStatus(r, { applicationId: app.id, to: 'OFFER' });
    expect(offer.status).toBe('OFFER');
    expect(offer.allowedNext).toEqual([]);

    const seen = await getMyApplication(ctxFor(s.student), app.id);
    expect(seen.status).toBe('OFFER');
    expect(seen.history.map((h) => `${h.from ?? '-'}>${h.to}`)).toEqual(['->APPLIED', 'APPLIED>SHORTLISTED', 'SHORTLISTED>INTERVIEW', 'INTERVIEW>OFFER']);
    expect(seen.latestNote).toBe('Interview on Monday at 10:00.');
    expect(await AuditLog.countDocuments({ action: 'APPLICATION_STATUS_CHANGED' })).toBe(3);
  });

  it.each([
    ['APPLIED', 'OFFER'],
    ['APPLIED', 'INTERVIEW'],
  ] as const)('rejects the invalid transition %s -> %s and keeps the previous status', async (_from, to) => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    await expect(updateApplicationStatus(ctxFor(s.recruiter), { applicationId: app.id, to })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await Application.findById(app.id))!.status).toBe('APPLIED');
  });

  it('treats REJECTED as final and records the optional reason', async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    const rejected = await updateApplicationStatus(ctxFor(s.recruiter), { applicationId: app.id, to: 'REJECTED', note: 'Position filled.' });
    expect(rejected.latestNote).toBe('Position filled.');
    await expect(updateApplicationStatus(ctxFor(s.recruiter), { applicationId: app.id, to: 'SHORTLISTED' })).rejects.toMatchObject({
      message: expect.stringMatching(/final/),
    });
  });

  it('applies concurrent updates atomically (only one wins)', async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    const results = await Promise.allSettled([
      updateApplicationStatus(ctxFor(s.recruiter), { applicationId: app.id, to: 'SHORTLISTED' }),
      updateApplicationStatus(ctxFor(s.recruiter), { applicationId: app.id, to: 'SHORTLISTED' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const doc = (await Application.findById(app.id))!;
    expect(doc.statusHistory).toHaveLength(2);
  });

  it("prevents students and other companies' recruiters from changing statuses", async () => {
    const s = await setup();
    const app = await applyToInternship(ctxFor(s.student), { internshipId: s.internship.id, cvUrl: CV });
    await expect(updateApplicationStatus(ctxFor(s.student), { applicationId: app.id, to: 'OFFER' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const otherCompany = await createCompany();
    const otherRecruiter = await createUser('RECRUITER', { companyId: otherCompany._id.toString() });
    await expect(updateApplicationStatus(ctxFor(otherRecruiter), { applicationId: app.id, to: 'SHORTLISTED' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await Application.findById(app.id))!.status).toBe('APPLIED');
  });
});
