import type { ApplicationStatus } from '@ijb/shared';
import { Application, AuditLog, User } from '@ijb/api/database';
import { getCareerOfficeStats, getPlatformOverview, getRecruiterStats, makeContext } from '@ijb/api/domain';
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { actorOf, createCompany, createOffice, createUser, ctxFor, insertInternship, NOW, TZ, world } from '../support/fixtures';

type W = Awaited<ReturnType<typeof world>>;

async function apply(internshipId: string, companyId: string, status: ApplicationStatus = 'APPLIED', appliedAt = new Date('2026-12-01T10:00:00Z')) {
  const student = await createUser('STUDENT');
  return Application.create({ studentId: student._id, internshipId, companyId, cvUrl: 'https://example.com/cv.pdf', status, appliedAt });
}

async function setCreatedAt(userId: string, at: Date) {
  await User.collection.updateOne({ _id: new Types.ObjectId(userId) }, { $set: { createdAt: at } });
}

function posting(w: W, extra: { status?: 'PENDING' | 'APPROVED' | 'REJECTED'; companyId?: string; careerOfficeId?: string } = {}) {
  return insertInternship({
    companyId: extra.companyId ?? w.company._id.toString(),
    careerOfficeId: extra.careerOfficeId ?? w.office._id.toString(),
    createdBy: w.recruiter.id,
    status: extra.status,
  });
}

describe('platform overview (owner)', () => {
  it('is refused to every other role and to anonymous callers', async () => {
    const w = await world();
    for (const u of [w.student, w.recruiter, w.officer]) await expect(getPlatformOverview(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(getPlatformOverview(ctxFor(null))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('returns zeroed counts for every status on an empty platform', async () => {
    const owner = await createUser('OWNER');
    const o = await getPlatformOverview(ctxFor(owner));
    expect(o.totals).toEqual({
      users: 1,
      students: 0,
      recruiters: 0,
      careerOfficeAdmins: 0,
      owners: 1,
      companies: 0,
      activeCompanies: 0,
      careerOffices: 0,
      internships: 0,
      applications: 0,
    });
    expect(o.internshipsByStatus).toEqual({ PENDING: 0, APPROVED: 0, REJECTED: 0 });
    expect(o.applicationsByStatus).toEqual({ APPLIED: 0, SHORTLISTED: 0, INTERVIEW: 0, OFFER: 0, REJECTED: 0 });
    expect(o.recentActivity).toEqual([]);
  });

  it('counts users, organizations, internships and applications by status from live data', async () => {
    const w = await world();
    await createCompany('Dormant Co', 'INACTIVE');
    await createOffice();
    const approved = await posting(w);
    await posting(w);
    await posting(w, { status: 'PENDING' });
    await posting(w, { status: 'REJECTED' });
    await apply(approved.id, w.company._id.toString(), 'APPLIED');
    await apply(approved.id, w.company._id.toString(), 'OFFER');
    await apply(approved.id, w.company._id.toString(), 'OFFER');

    const o = await getPlatformOverview(ctxFor(w.owner));
    expect(o.totals).toEqual({
      users: 7, // world() + three applicants
      students: 4,
      recruiters: 1,
      careerOfficeAdmins: 1,
      owners: 1,
      companies: 2,
      activeCompanies: 1,
      careerOffices: 2,
      internships: 4,
      applications: 3,
    });
    expect(o.internshipsByStatus).toEqual({ PENDING: 1, APPROVED: 2, REJECTED: 1 });
    expect(o.applicationsByStatus).toEqual({ APPLIED: 1, SHORTLISTED: 0, INTERVIEW: 0, OFFER: 2, REJECTED: 0 });
  });

  it('buckets registrations and applications per day in the platform timezone over the requested window', async () => {
    const w = await world();
    for (const u of [w.owner, w.officer, w.recruiter, w.student]) await setCreatedAt(u.id, new Date('2025-01-01T00:00:00Z'));
    // 22:30 UTC on 6 Dec is already 00:30 on 7 Dec in Cairo (UTC+2); 21:30 UTC is still 6 Dec.
    await setCreatedAt(w.student.id, new Date('2026-12-06T22:30:00Z'));
    await setCreatedAt(w.recruiter.id, new Date('2026-12-06T21:30:00Z'));
    const p = await posting(w);
    const recent = await apply(p.id, w.company._id.toString(), 'APPLIED', new Date('2026-12-05T12:00:00Z'));
    const old = await apply(p.id, w.company._id.toString(), 'APPLIED', new Date('2026-10-01T12:00:00Z'));
    // The applicants themselves registered long ago.
    await setCreatedAt(recent.studentId.toString(), new Date('2025-01-01T00:00:00Z'));
    await setCreatedAt(old.studentId.toString(), new Date('2025-01-01T00:00:00Z'));

    const o = await getPlatformOverview(ctxFor(w.owner, NOW), 7);
    expect(o.trend).toEqual([
      { date: '2026-12-01', registrations: 0, applications: 0 },
      { date: '2026-12-02', registrations: 0, applications: 0 },
      { date: '2026-12-03', registrations: 0, applications: 0 },
      { date: '2026-12-04', registrations: 0, applications: 0 },
      { date: '2026-12-05', registrations: 0, applications: 1 },
      { date: '2026-12-06', registrations: 1, applications: 0 },
      { date: '2026-12-07', registrations: 1, applications: 0 },
    ]);
    // The application from October is outside the window but still part of the totals.
    expect(o.totals.applications).toBe(2);
    expect((await getPlatformOverview(ctxFor(w.owner, NOW))).trend).toHaveLength(30);
  });

  it('shows the 8 most recent audit entries, excluding sign-ins, newest first', async () => {
    const owner = await createUser('OWNER');
    const base = Date.UTC(2026, 11, 1);
    await AuditLog.create(
      Array.from({ length: 10 }, (_, i) => ({
        actorEmail: i === 9 ? null : 'owner@x.test',
        action: 'COMPANY_UPDATED' as const,
        targetType: 'Company',
        summary: `update ${i}`,
        at: new Date(base + i * 1000),
      })),
    );
    await AuditLog.create({ actorEmail: 'someone@x.test', action: 'USER_SIGNED_IN', targetType: 'User', summary: 'signed in', at: new Date(base + 60_000) });

    const o = await getPlatformOverview(ctxFor(owner));
    expect(o.recentActivity.map((a) => a.summary)).toEqual(['update 9', 'update 8', 'update 7', 'update 6', 'update 5', 'update 4', 'update 3', 'update 2']);
    expect(o.recentActivity[0]).toMatchObject({ action: 'COMPANY_UPDATED', actorEmail: 'system', at: new Date(base + 9000).toISOString() });
    expect(o.recentActivity[1]!.actorEmail).toBe('owner@x.test');
  });
});

describe('recruiter dashboard stats', () => {
  it('counts only the recruiter’s own company postings and applications, with a 30-day trend', async () => {
    const w = await world();
    const companyId = w.company._id.toString();
    const other = await createCompany('Other Co');
    const otherId = other._id.toString();
    const own = await posting(w);
    await posting(w, { status: 'PENDING' });
    const foreign = await posting(w, { companyId: otherId });
    await posting(w, { companyId: otherId, status: 'REJECTED' });
    await apply(own.id, companyId, 'APPLIED', new Date('2026-12-07T08:00:00Z'));
    await apply(own.id, companyId, 'SHORTLISTED', new Date('2026-12-07T09:00:00Z'));
    await apply(own.id, companyId, 'INTERVIEW', new Date('2026-12-02T09:00:00Z'));
    await apply(foreign.id, otherId, 'OFFER', new Date('2026-12-07T09:00:00Z'));

    const stats = await getRecruiterStats(ctxFor(w.recruiter, NOW));
    expect(stats.internshipsByStatus).toEqual({ PENDING: 1, APPROVED: 1, REJECTED: 0 });
    expect(stats.applicationsByStatus).toEqual({ APPLIED: 1, SHORTLISTED: 1, INTERVIEW: 1, OFFER: 0, REJECTED: 0 });
    expect(stats.trend).toHaveLength(30);
    expect(stats.trend.at(-1)).toEqual({ date: '2026-12-07', applications: 2 });
    expect(stats.trend.find((d) => d.date === '2026-12-02')).toEqual({ date: '2026-12-02', applications: 1 });
    expect(stats.trend.reduce((n, d) => n + d.applications, 0)).toBe(3);
  });

  it('is refused to non-recruiters and to a recruiter session without a company', async () => {
    const w = await world();
    for (const u of [w.student, w.officer, w.owner]) await expect(getRecruiterStats(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const unlinked = makeContext({ ...actorOf(w.recruiter), companyId: null }, { now: NOW, timeZone: TZ });
    await expect(getRecruiterStats(unlinked)).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Your account is not linked to a company.' });
  });
});

describe('career office dashboard stats', () => {
  it('counts only the officer’s own office postings, while the owner sees every office', async () => {
    const w = await world();
    const otherOffice = await createOffice();
    const otherOfficeId = otherOffice._id.toString();
    await posting(w, { status: 'PENDING' });
    await posting(w, { status: 'PENDING' });
    await posting(w, { status: 'APPROVED' });
    await posting(w, { careerOfficeId: otherOfficeId, status: 'REJECTED' });
    await posting(w, { careerOfficeId: otherOfficeId, status: 'PENDING' });

    expect(await getCareerOfficeStats(ctxFor(w.officer))).toEqual({ PENDING: 2, APPROVED: 1, REJECTED: 0 });
    expect(await getCareerOfficeStats(ctxFor(w.owner))).toEqual({ PENDING: 3, APPROVED: 1, REJECTED: 1 });
    const otherOfficer = await createUser('CAREER_OFFICE', { careerOfficeId: otherOfficeId });
    expect(await getCareerOfficeStats(ctxFor(otherOfficer))).toEqual({ PENDING: 1, APPROVED: 0, REJECTED: 1 });
  });

  it('is refused to students, recruiters and an officer session without an office', async () => {
    const w = await world();
    for (const u of [w.student, w.recruiter]) await expect(getCareerOfficeStats(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const unlinked = makeContext({ ...actorOf(w.officer), careerOfficeId: null }, { now: NOW, timeZone: TZ });
    await expect(getCareerOfficeStats(unlinked)).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Your account is not linked to a career office.' });
  });
});
