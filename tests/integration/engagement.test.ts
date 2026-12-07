import { describe, expect, it } from 'vitest';
import {
  applyToInternship,
  computeJourneyStats,
  getActivity,
  getInternshipViewerState,
  getPublicStats,
  getStudentStats,
  listSavedInternships,
  saveInternship,
  unsaveInternship,
} from '@ijb/api/domain';
import { ctxFor, insertInternship, NOW, world } from '../support/fixtures';

describe('saved internships', () => {
  it('lets a student save, list and unsave an approved posting (idempotent)', async () => {
    const w = await world();
    const p = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id });
    const ctx = ctxFor(w.student);
    await saveInternship(ctx, p.id);
    await saveInternship(ctx, p.id); // second save is a no-op
    const list = await listSavedInternships(ctx);
    expect(list.total).toBe(1);
    expect(list.items[0]?.id).toBe(p.id);
    expect((await getInternshipViewerState(ctx, p.id)).saved).toBe(true);
    await unsaveInternship(ctx, p.id);
    expect((await listSavedInternships(ctx)).total).toBe(0);
  });

  it('refuses to save a posting that students cannot see', async () => {
    const w = await world();
    const pending = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING' });
    await expect(saveInternship(ctxFor(w.student), pending.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('is student-only and private to each student', async () => {
    const w = await world();
    const other = await world();
    const p = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id });
    await expect(saveInternship(ctxFor(w.recruiter), p.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await saveInternship(ctxFor(w.student), p.id);
    expect((await listSavedInternships(ctxFor(other.student))).total).toBe(0);
    expect((await getInternshipViewerState(ctxFor(other.student), p.id)).saved).toBe(false);
  });

  it('gives anonymous and non-student viewers an empty viewer state', async () => {
    const w = await world();
    const p = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id });
    expect(await getInternshipViewerState(ctxFor(null), p.id)).toEqual({ application: null, saved: false });
    expect(await getInternshipViewerState(ctxFor(w.owner), p.id)).toEqual({ application: null, saved: false });
  });
});

describe('stats and activity', () => {
  it('counts only open, approved postings of active companies publicly', async () => {
    const w = await world();
    await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id });
    await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING' });
    await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: '2020-01-01' });
    const stats = await getPublicStats(NOW);
    expect(stats.openInternships).toBe(1);
    expect(stats.companies).toBe(1);
  });

  it("scopes each role's activity feed to its own data", async () => {
    const w = await world();
    const other = await world();
    const p = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, title: 'Visible Posting' });
    await applyToInternship(ctxFor(w.student), { internshipId: p.id, cvUrl: 'https://example.com/cv.pdf' });

    const mine = await getActivity(ctxFor(w.recruiter));
    expect(mine.some((a) => a.title.includes('Visible Posting'))).toBe(true);
    const theirs = await getActivity(ctxFor(other.recruiter));
    expect(theirs.some((a) => a.title.includes('Visible Posting'))).toBe(false);

    const student = await getActivity(ctxFor(w.student));
    expect(student[0]?.href).toMatch(/^\/student\/applications\//);
    expect((await getActivity(ctxFor(other.student))).length).toBe(0);
    await expect(getActivity(ctxFor(null))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it("summarises a student's applications", async () => {
    const w = await world();
    const p = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id });
    await applyToInternship(ctxFor(w.student), { internshipId: p.id, cvUrl: 'https://example.com/cv.pdf' });
    await saveInternship(ctxFor(w.student), p.id);
    const s = await getStudentStats(ctxFor(w.student));
    expect(s.counts.APPLIED).toBe(1);
    expect(s.saved).toBe(1);
  });
});

describe('journey statistics', () => {
  it('derives every number from the published entries', () => {
    const base = { images: [], storyIds: [], category: 'feature', sprint: 1, workStatus: 'completed' } as const;
    const stats = computeJourneyStats(
      [
        { ...base, date: '2026-11-13', storyIds: ['IJB-5'] },
        { ...base, date: '2026-12-07', workStatus: 'in_progress', storyIds: ['IJB-6'] },
      ] as never,
      5,
    );
    expect(stats.days).toBe(25);
    expect(stats.milestones).toBe(1);
    expect(stats.storiesCompleted).toBe(1); // in-progress work is not counted
    expect(stats.teamSize).toBe(5);
  });
});
