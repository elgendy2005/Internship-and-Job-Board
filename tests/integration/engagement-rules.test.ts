import { Application, AuditLog, CareerOffice, ChangelogEntry, Company, Internship, SavedInternship, TeamMember } from '@ijb/api/database';
import {
  applyToInternship,
  companyApplicationTrend,
  computeJourneyStats,
  createInternship,
  getActivity,
  getInternshipViewerState,
  getJourneyData,
  getPublicStats,
  getPublishedEntryOrThrow,
  getStudentStats,
  getViewerStates,
  listSavedInternships,
  recordAudit,
  reviewInternship,
  saveInternship,
  unsaveInternship,
  updateApplicationStatus,
  updateInternship,
} from '@ijb/api/domain';
import type { ChangelogCategory, ChangelogEntryView, PublishState, WorkStatus } from '@ijb/shared';
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { actorOf, createCompany, createOffice, createUser, ctxFor, insertInternship, NOW, postingInput, world } from '../support/fixtures';

const CV = 'https://example.com/cv.pdf';
const MISSING_ID = '0123456789abcdef01234567';

type World = Awaited<ReturnType<typeof world>>;
const posting = (w: World, extra: Partial<Parameters<typeof insertInternship>[0]> = {}) =>
  insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, ...extra });
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

describe('saved internships: edge cases', () => {
  it('lists saved postings newest first, 24 per page', async () => {
    const w = await world();
    const ids: string[] = [];
    for (let i = 0; i < 25; i++) {
      const p = await posting(w, { title: `Saved posting ${i}` });
      await saveInternship(ctxFor(w.student, at(i)), p.id);
      ids.push(p.id);
    }
    const first = await listSavedInternships(ctxFor(w.student));
    expect(first).toMatchObject({ total: 25, page: 1, pageSize: 24, pageCount: 2 });
    expect(first.items[0]!.id).toBe(ids[24]);
    const second = await listSavedInternships(ctxFor(w.student), { page: 2 });
    expect(second.items.map((i) => i.id)).toEqual([ids[0]]);
  });

  it('keeps the original save time when saving again', async () => {
    const w = await world();
    const p = await posting(w);
    await saveInternship(ctxFor(w.student, at(0)), p.id);
    await saveInternship(ctxFor(w.student, at(30)), p.id);
    const rows = await SavedInternship.find({ studentId: w.student._id }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.savedAt.toISOString()).toBe(NOW.toISOString());
  });

  it('hides saved postings that are no longer public', async () => {
    const w = await world();
    const stays = await posting(w, { title: 'Still public' });
    const rejected = await posting(w, { title: 'Later rejected' });
    await saveInternship(ctxFor(w.student), stays.id);
    await saveInternship(ctxFor(w.student, at(1)), rejected.id);
    await Internship.updateOne({ _id: rejected._id }, { $set: { status: 'REJECTED' } });
    expect((await listSavedInternships(ctxFor(w.student))).items.map((i) => i.title)).toEqual(['Still public']);

    await Company.updateOne({ _id: w.company._id }, { $set: { status: 'INACTIVE' } });
    expect((await listSavedInternships(ctxFor(w.student))).items).toEqual([]);
  });

  it('validates ids, reports unknown postings and treats unsaving a non-saved posting as a no-op', async () => {
    const w = await world();
    const p = await posting(w);
    await expect(saveInternship(ctxFor(w.student), 'bad-id')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(saveInternship(ctxFor(w.student), MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(unsaveInternship(ctxFor(w.student), 'bad-id')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(unsaveInternship(ctxFor(w.student), p.id)).resolves.toBeUndefined();
    await expect(unsaveInternship(ctxFor(w.recruiter), p.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(listSavedInternships(ctxFor(null))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(await SavedInternship.countDocuments()).toBe(0);
  });

  it("unsaving removes only the caller's own bookmark", async () => {
    const w = await world();
    const other = await createUser('STUDENT');
    const p = await posting(w);
    await saveInternship(ctxFor(w.student), p.id);
    await saveInternship(ctxFor(other), p.id);
    await unsaveInternship(ctxFor(other), p.id);
    expect((await getInternshipViewerState(ctxFor(w.student), p.id)).saved).toBe(true);
    expect((await getInternshipViewerState(ctxFor(other), p.id)).saved).toBe(false);
  });
});

describe('viewer state', () => {
  it("reports the student's application and saved flag for a single posting", async () => {
    const w = await world();
    const p = await posting(w);
    const app = await applyToInternship(ctxFor(w.student), { internshipId: p.id, cvUrl: CV });
    await saveInternship(ctxFor(w.student), p.id);
    expect(await getInternshipViewerState(ctxFor(w.student), p.id)).toEqual({ application: { id: app.id, status: 'APPLIED' }, saved: true });
    expect(await getInternshipViewerState(ctxFor(w.student), 'not-an-id')).toEqual({ application: null, saved: false });
  });

  it('gives a suspended student an empty viewer state', async () => {
    const w = await world();
    const p = await posting(w);
    await saveInternship(ctxFor(w.student), p.id);
    const suspended = { ...actorOf(w.student), status: 'SUSPENDED' as const };
    const ctx = { ...ctxFor(w.student), actor: suspended };
    expect(await getInternshipViewerState(ctx, p.id)).toEqual({ application: null, saved: false });
    expect(await getViewerStates(ctx, [p.id])).toEqual({});
  });

  it('builds a map for many postings, de-duplicating and dropping malformed ids', async () => {
    const w = await world();
    const applied = await posting(w, { title: 'Applied posting' });
    const saved = await posting(w, { title: 'Saved posting' });
    const untouched = await posting(w, { title: 'Untouched posting' });
    const app = await applyToInternship(ctxFor(w.student), { internshipId: applied.id, cvUrl: CV });
    await updateApplicationStatus(ctxFor(w.recruiter), { applicationId: app.id, to: 'SHORTLISTED' });
    await saveInternship(ctxFor(w.student), saved.id);

    const states = await getViewerStates(ctxFor(w.student), [applied.id, saved.id, untouched.id, applied.id, 'garbage']);
    expect(states).toEqual({
      [applied.id]: { application: { id: app.id, status: 'SHORTLISTED' }, saved: false },
      [saved.id]: { application: null, saved: true },
      [untouched.id]: { application: null, saved: false },
    });

    // Another student's data never leaks into the map.
    const other = await createUser('STUDENT');
    expect(Object.values(await getViewerStates(ctxFor(other), [applied.id, saved.id]))).toEqual([
      { application: null, saved: false },
      { application: null, saved: false },
    ]);
  });

  it('returns an empty map for non-students, anonymous viewers and empty input, and caps at 100 ids', async () => {
    const w = await world();
    const p = await posting(w);
    expect(await getViewerStates(ctxFor(null), [p.id])).toEqual({});
    expect(await getViewerStates(ctxFor(w.recruiter), [p.id])).toEqual({});
    expect(await getViewerStates(ctxFor(w.owner), [p.id])).toEqual({});
    expect(await getViewerStates(ctxFor(w.student), [])).toEqual({});
    expect(await getViewerStates(ctxFor(w.student), ['x', 'y'])).toEqual({});
    const many = Array.from({ length: 150 }, () => new Types.ObjectId().toHexString());
    expect(Object.keys(await getViewerStates(ctxFor(w.student), many))).toHaveLength(100);
  });
});

describe('statistics', () => {
  it('public stats count active career offices, all applications and exclude closed postings', async () => {
    const w = await world();
    await createOffice(); // a second active office
    const inactiveOffice = await createOffice();
    await CareerOffice.updateOne({ _id: inactiveOffice._id }, { $set: { status: 'INACTIVE' } });
    const open = await posting(w);
    const closed = await posting(w);
    await Internship.updateOne({ _id: closed._id }, { $set: { isOpen: false } });
    await createCompany('Dormant Co', 'INACTIVE');
    await applyToInternship(ctxFor(w.student), { internshipId: open.id, cvUrl: CV });

    expect(await getPublicStats(NOW)).toEqual({ openInternships: 1, companies: 1, careerOffices: 2, applications: 1 });
  });

  it('student stats start at zero for every status and are student-only', async () => {
    const w = await world();
    const s = await getStudentStats(ctxFor(w.student));
    expect(s).toEqual({ counts: { APPLIED: 0, SHORTLISTED: 0, INTERVIEW: 0, OFFER: 0, REJECTED: 0 }, saved: 0 });
    await expect(getStudentStats(ctxFor(w.recruiter))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it("buckets a company's daily applications by the platform timezone", async () => {
    const w = await world();
    const other = await world();
    const p = await posting(w);
    const foreign = await posting(other);
    const apply = async (when: string) =>
      applyToInternship(ctxFor(await createUser('STUDENT'), new Date(when)), { internshipId: p.id, cvUrl: CV });
    await apply('2026-12-06T22:30:00Z'); // 00:30 on 7 Dec in Cairo
    await apply('2026-12-06T21:30:00Z'); // 23:30 on 6 Dec in Cairo
    await apply('2026-12-05T08:00:00Z');
    await apply('2026-12-01T08:00:00Z'); // outside a 3-day window
    await applyToInternship(ctxFor(other.student), { internshipId: foreign.id, cvUrl: CV });

    expect(await companyApplicationTrend(ctxFor(w.recruiter), 3)).toEqual([
      { date: '2026-12-05', applications: 1 },
      { date: '2026-12-06', applications: 1 },
      { date: '2026-12-07', applications: 1 },
    ]);

    const month = await companyApplicationTrend(ctxFor(w.recruiter));
    expect(month).toHaveLength(30);
    expect(month[0]!.date).toBe('2026-11-08');
    expect(month.reduce((n, d) => n + d.applications, 0)).toBe(4);

    await expect(companyApplicationTrend(ctxFor(w.student))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('activity feed per role', () => {
  it('shows a student their applications and status changes, newest first, with notes', async () => {
    const w = await world();
    const p = await posting(w, { title: 'Data Analyst Intern' });
    const app = await applyToInternship(ctxFor(w.student), { internshipId: p.id, cvUrl: CV });
    await updateApplicationStatus(ctxFor(w.recruiter, at(10)), { applicationId: app.id, to: 'SHORTLISTED', note: 'Great portfolio.' });

    const feed = await getActivity(ctxFor(w.student));
    expect(feed.map((i) => [i.kind, i.title, i.detail])).toEqual([
      ['status', 'Data Analyst Intern: Shortlisted', 'Great portfolio.'],
      ['application', 'You applied to Data Analyst Intern', null],
    ]);
    expect(feed.every((i) => i.href === `/student/applications/${app.id}`)).toBe(true);
    expect(await getActivity(ctxFor(w.student), 1)).toHaveLength(1);
  });

  it("shows a recruiter new applicants and review decisions on the company's postings", async () => {
    const w = await world();
    const ok = await createInternship(ctxFor(w.recruiter, at(0)), postingInput(w.office.id, { title: 'Approved Posting' }));
    const bad = await createInternship(ctxFor(w.recruiter, at(1)), postingInput(w.office.id, { title: 'Rejected Posting' }));
    await reviewInternship(ctxFor(w.officer, at(2)), { internshipId: ok.id, decision: 'APPROVE' });
    await reviewInternship(ctxFor(w.officer, at(3)), { internshipId: bad.id, decision: 'REJECT', reason: 'Please add a stipend.' });
    const app = await applyToInternship(ctxFor(w.student, at(4)), { internshipId: ok.id, cvUrl: CV });

    const feed = await getActivity(ctxFor(w.recruiter));
    expect(feed.map((i) => [i.kind, i.title, i.detail, i.href])).toEqual([
      ['application', `${w.student.name} applied to Approved Posting`, null, `/recruiter/applicants/${app.id}`],
      ['review', 'Rejected Posting was rejected', 'Please add a stipend.', `/recruiter/internships/${bad.id}`],
      ['review', 'Approved Posting was approved', null, `/recruiter/internships/${ok.id}`],
    ]); // submissions are not echoed back to the recruiter
  });

  it('shows a career office submissions, resubmissions and decisions for its office only', async () => {
    const w = await world();
    const otherOffice = await createOffice();
    const p1 = await createInternship(ctxFor(w.recruiter, at(0)), postingInput(w.office.id, { title: 'Posting One' }));
    await reviewInternship(ctxFor(w.officer, at(1)), { internshipId: p1.id, decision: 'REJECT', reason: 'Missing weekly hours.' });
    await updateInternship(ctxFor(w.recruiter, at(2)), p1.id, postingInput(w.office.id, { title: 'Posting One' }));
    const p2 = await createInternship(ctxFor(w.recruiter, at(3)), postingInput(w.office.id, { title: 'Posting Two' }));
    await reviewInternship(ctxFor(w.officer, at(4)), { internshipId: p2.id, decision: 'APPROVE' });
    await createInternship(ctxFor(w.recruiter, at(5)), postingInput(otherOffice.id, { title: 'Elsewhere Posting' }));

    const feed = await getActivity(ctxFor(w.officer));
    const c = w.company.name;
    expect(feed.map((i) => [i.kind, i.title, i.href])).toEqual([
      ['review', 'Posting Two approved', null],
      ['submission', `${c} submitted Posting Two`, null],
      ['submission', `${c} resubmitted Posting One`, `/career-office/review/${p1.id}`],
      ['review', 'Posting One rejected', `/career-office/review/${p1.id}`],
      ['submission', `${c} submitted Posting One`, `/career-office/review/${p1.id}`],
    ]);
    expect(feed.find((i) => i.title === 'Posting One rejected')?.detail).toBe('Missing weekly hours.');
  });

  it('shows the owner the audit trail without sign-in noise', async () => {
    const w = await world();
    await recordAudit(actorOf(w.student), { action: 'USER_SIGNED_IN', targetType: 'User', targetId: w.student.id, summary: 'signed in' });
    await createInternship(ctxFor(w.recruiter), postingInput(w.office.id, { title: 'Audited Posting' }));

    const feed = await getActivity(ctxFor(w.owner));
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatchObject({
      kind: 'audit',
      title: `"Audited Posting" submitted for review by ${w.company.name}`,
      detail: w.recruiter.email,
      href: '/owner/audit',
    });
    expect(await AuditLog.countDocuments({ action: 'USER_SIGNED_IN' })).toBe(1);
  });

  it('uses fallbacks when the referenced posting or student no longer exists', async () => {
    const w = await world();
    const p = await posting(w);
    await applyToInternship(ctxFor(w.student), { internshipId: p.id, cvUrl: CV });
    await Application.updateOne({}, { $set: { studentId: new Types.ObjectId() } });
    await Internship.deleteOne({ _id: p._id });
    const feed = await getActivity(ctxFor(w.recruiter));
    expect(feed.map((i) => i.title)).toEqual(['A student applied to a posting']);
  });
});

describe('development journey (public)', () => {
  type EntryOverrides = {
    slug: string;
    chapter?: number;
    date?: string;
    sprint?: number;
    category?: ChangelogCategory;
    workStatus?: WorkStatus;
    publishState?: PublishState;
    storyIds?: string[];
    contributors?: { memberId: Types.ObjectId; contribution: string; verifiedBy: Types.ObjectId }[];
  };
  const entry = (overrides: EntryOverrides) => ({
    chapter: 1,
    title: 'A chapter',
    date: '2026-11-01',
    sprint: 1,
    category: 'feature' as const,
    summary: 'What happened in this chapter.',
    workStatus: 'completed' as const,
    publishState: 'published' as const,
    ...overrides,
  });

  it('serves only published chapters with stats derived from them and the team', async () => {
    const editor = await createUser('OWNER');
    const member = await TeamMember.create({ name: 'Dina', slug: 'dina', roles: [{ role: 'Developer', fromSprint: 0 }] });
    await TeamMember.create({ name: 'Omar', slug: 'omar', roles: [] });
    await ChangelogEntry.create(
      entry({
        slug: 'kickoff',
        chapter: 1,
        date: '2026-11-01',
        storyIds: ['IJB-5'],
        contributors: [{ memberId: member._id, contribution: 'OAuth', verifiedBy: editor._id }],
      }),
    );
    await ChangelogEntry.create(entry({ slug: 'release-one', chapter: 2, date: '2026-11-10', sprint: 2, category: 'release', workStatus: 'verified', storyIds: ['IJB-6'] }));
    await ChangelogEntry.create(entry({ slug: 'secret-draft', chapter: 3, date: '2026-12-01', publishState: 'draft', storyIds: ['IJB-7'] }));

    const data = await getJourneyData();
    expect(data.entries.map((e) => e.slug)).toEqual(['kickoff', 'release-one']);
    expect(data.entries[0]!.contributors[0]).toMatchObject({ name: 'Dina', contribution: 'OAuth' });
    expect(data.team.map((t) => t.name)).toEqual(['Dina', 'Omar']);
    expect(data.stats).toMatchObject({
      teamSize: 2,
      milestones: 2,
      totalMilestones: 2,
      storiesCompleted: 2,
      storyPointsCompleted: 10,
      releases: 1,
      verified: 1,
      firstDate: '2026-11-01',
      lastDate: '2026-11-10',
      days: 10,
      sprints: [1, 2],
    });

    expect((await getPublishedEntryOrThrow('kickoff')).title).toBe('A chapter');
    await expect(getPublishedEntryOrThrow('secret-draft')).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Chapter not found.' });
    await expect(getPublishedEntryOrThrow('../../etc')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('computes empty stats when nothing is published', () => {
    const stats = computeJourneyStats([], 4);
    expect(stats).toMatchObject({ teamSize: 4, milestones: 0, totalMilestones: 0, storiesCompleted: 0, days: 0, firstDate: null, lastDate: null, sprints: [], screenshots: 0 });
    expect(stats.totalStories).toBeGreaterThan(0);
  });

  it('ignores unknown story ids, counts screenshots, and de-duplicates stories', () => {
    const base = { images: [], storyIds: [], category: 'feature', sprint: 1, workStatus: 'completed', date: '2026-11-01' };
    const entries = [
      { ...base, storyIds: ['IJB-5', 'NOT-A-STORY'], images: [{}, {}] },
      { ...base, storyIds: ['IJB-5'], sprint: 3, images: [{}] },
      { ...base, storyIds: ['IJB-6'], workStatus: 'planned', sprint: 2 },
    ] as unknown as ChangelogEntryView[];
    const stats = computeJourneyStats(entries, 1);
    expect(stats).toMatchObject({ storiesCompleted: 1, storyPointsCompleted: 5, screenshots: 3, sprints: [1, 2, 3], days: 1, milestones: 2 });
  });
});
