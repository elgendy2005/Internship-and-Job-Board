import { Internship } from '@ijb/api/database';
import {
  createInternship,
  getCompanyInternship,
  getInternshipForReview,
  getPublicInternship,
  listPendingInternships,
  reviewInternship,
  searchInternships,
  updateInternship,
} from '@ijb/api/domain';
import { describe, expect, it } from 'vitest';
import { createCompany, createOffice, createUser, ctxFor, insertInternship, NOW, postingInput, world } from '../support/fixtures';

describe('create internship posting (IJB-6, IJB-7)', () => {
  it('saves a valid posting as PENDING for the recruiter company, ignoring a client-sent status', async () => {
    const w = await world();
    const view = await createInternship(ctxFor(w.recruiter), {
      ...postingInput(w.office._id.toString()),
      status: 'APPROVED',
      companyId: '000000000000000000000000',
    });
    expect(view.status).toBe('PENDING');
    expect(view.company.id).toBe(w.company._id.toString());
    expect(view.deadlineAt).toBe('2027-01-31T21:59:59.999Z'); // end of day, Cairo
    expect(view.reviewHistory?.[0]?.decision).toBe('SUBMITTED');
  });

  it('rejects missing required fields and a past deadline on the server', async () => {
    const w = await world();
    await expect(createInternship(ctxFor(w.recruiter), { careerOfficeId: w.office._id.toString() })).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: expect.objectContaining({ title: expect.any(Array), description: expect.any(Array) }),
    });
    await expect(
      createInternship(ctxFor(w.recruiter), postingInput(w.office._id.toString(), { deadlineDate: '2026-12-07' })),
    ).rejects.toMatchObject({ code: 'VALIDATION', fieldErrors: { deadlineDate: [expect.stringMatching(/future/)] } });
    expect(await Internship.countDocuments()).toBe(0);
  });

  it('only recruiters can create postings', async () => {
    const w = await world();
    for (const u of [w.student, w.officer, w.owner]) {
      await expect(createInternship(ctxFor(u), postingInput(w.office._id.toString()))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    await expect(createInternship(ctxFor(null), postingInput(w.office._id.toString()))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('blocks recruiters of a suspended company', async () => {
    const company = await createCompany('Suspended Inc', 'INACTIVE');
    const office = await createOffice();
    const recruiter = await createUser('RECRUITER', { companyId: company._id.toString() });
    await expect(createInternship(ctxFor(recruiter), postingInput(office._id.toString()))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it("prevents a recruiter from reading or editing another company's posting (IDOR)", async () => {
    const w = await world();
    const posting = await createInternship(ctxFor(w.recruiter), postingInput(w.office._id.toString()));
    const otherCompany = await createCompany();
    const otherRecruiter = await createUser('RECRUITER', { companyId: otherCompany._id.toString() });
    await expect(getCompanyInternship(ctxFor(otherRecruiter), posting.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(updateInternship(ctxFor(otherRecruiter), posting.id, postingInput(w.office._id.toString()))).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('sends an edited approved posting back to PENDING and keeps its review history', async () => {
    const w = await world();
    const posting = await createInternship(ctxFor(w.recruiter), postingInput(w.office._id.toString()));
    await reviewInternship(ctxFor(w.officer), { internshipId: posting.id, decision: 'APPROVE' });
    const edited = await updateInternship(ctxFor(w.recruiter), posting.id, postingInput(w.office._id.toString(), { title: 'Backend Intern (updated)' }));
    expect(edited.status).toBe('PENDING');
    expect(edited.reviewHistory?.map((h) => h.decision)).toEqual(['SUBMITTED', 'APPROVED', 'RESUBMITTED']);
  });
});

describe('review and approve (IJB-11, IJB-15)', () => {
  it('lists pending postings of the reviewer office only, oldest first', async () => {
    const w = await world();
    const otherOffice = await createOffice();
    const a = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING', title: 'First posting' });
    await new Promise((r) => setTimeout(r, 5));
    await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING', title: 'Second posting' });
    await insertInternship({ companyId: w.company.id, careerOfficeId: otherOffice.id, createdBy: w.recruiter.id, status: 'PENDING', title: 'Other office' });
    await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'APPROVED' });

    const page = await listPendingInternships(ctxFor(w.officer));
    expect(page.items.map((i) => i.title)).toEqual(['First posting', 'Second posting']);
    expect((await getInternshipForReview(ctxFor(w.officer), a.id)).title).toBe('First posting');
    // The Owner sees every office.
    expect((await listPendingInternships(ctxFor(w.owner))).total).toBe(3);
  });

  it('approval publishes the posting to students; rejection requires a reason and stays hidden', async () => {
    const w = await world();
    const p1 = await createInternship(ctxFor(w.recruiter), postingInput(w.office._id.toString(), { title: 'Approved Internship' }));
    const p2 = await createInternship(ctxFor(w.recruiter), postingInput(w.office._id.toString(), { title: 'Rejected Internship' }));

    await expect(getPublicInternship(p1.id, NOW)).rejects.toMatchObject({ code: 'NOT_FOUND' }); // pending is hidden

    const approved = await reviewInternship(ctxFor(w.officer), { internshipId: p1.id, decision: 'APPROVE' });
    expect(approved.status).toBe('APPROVED');
    expect(approved.reviewHistory?.at(-1)).toMatchObject({ decision: 'APPROVED', actorRole: 'CAREER_OFFICE' });

    await expect(reviewInternship(ctxFor(w.officer), { internshipId: p2.id, decision: 'REJECT', reason: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const rejected = await reviewInternship(ctxFor(w.officer), { internshipId: p2.id, decision: 'REJECT', reason: 'Please add the stipend and weekly hours.' });
    expect(rejected).toMatchObject({ status: 'REJECTED', rejectionReason: 'Please add the stipend and weekly hours.' });

    // Recruiter can see the reason.
    expect((await getCompanyInternship(ctxFor(w.recruiter), p2.id)).rejectionReason).toMatch(/stipend/);

    const results = await searchInternships({}, NOW);
    expect(results.items.map((i) => i.title)).toEqual(['Approved Internship']);
    await expect(getPublicInternship(p2.id, NOW)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('a posting can be decided only once (no double approval)', async () => {
    const w = await world();
    const p = await createInternship(ctxFor(w.recruiter), postingInput(w.office._id.toString()));
    const decisions = await Promise.allSettled([
      reviewInternship(ctxFor(w.officer), { internshipId: p.id, decision: 'APPROVE' }),
      reviewInternship(ctxFor(w.owner), { internshipId: p.id, decision: 'REJECT', reason: 'Conflicting decision for testing.' }),
    ]);
    expect(decisions.filter((d) => d.status === 'fulfilled')).toHaveLength(1);
    expect(decisions.filter((d) => d.status === 'rejected')[0]).toMatchObject({ reason: { code: 'CONFLICT' } });
  });

  it("a career office admin cannot review another office's posting, and others cannot review at all", async () => {
    const w = await world();
    const otherOffice = await createOffice();
    const otherOfficer = await createUser('CAREER_OFFICE', { careerOfficeId: otherOffice._id.toString() });
    const p = await createInternship(ctxFor(w.recruiter), postingInput(w.office._id.toString()));

    await expect(reviewInternship(ctxFor(otherOfficer), { internshipId: p.id, decision: 'APPROVE' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getInternshipForReview(ctxFor(otherOfficer), p.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(reviewInternship(ctxFor(w.recruiter), { internshipId: p.id, decision: 'APPROVE' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(reviewInternship(ctxFor(w.student), { internshipId: p.id, decision: 'APPROVE' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await Internship.findById(p.id))!.status).toBe('PENDING');
  });
});

describe('discover internships (IJB-8, IJB-9, IJB-10)', () => {
  it('shows only approved postings of active companies, with search, filters, sorting and pagination', async () => {
    const w = await world();
    const suspended = await createCompany('Hidden Co', 'INACTIVE');
    const base = { careerOfficeId: w.office.id, createdBy: w.recruiter.id };
    await insertInternship({ ...base, companyId: w.company.id, title: 'React Frontend Intern', skills: ['React', 'TypeScript'], location: 'Cairo' });
    await insertInternship({ ...base, companyId: w.company.id, title: 'Machine Learning Intern', skills: ['Python'], location: 'Alexandria', type: 'RESEARCH' });
    await insertInternship({ ...base, companyId: w.company.id, title: 'Pending Intern', status: 'PENDING' });
    await insertInternship({ ...base, companyId: w.company.id, title: 'Rejected Intern', status: 'REJECTED' });
    await insertInternship({ ...base, companyId: suspended.id, title: 'Suspended Company Intern' });
    await insertInternship({ ...base, companyId: w.company.id, title: 'Expired Intern', deadlineDate: '2026-11-30', skills: ['Excel'] });

    const all = await searchInternships({}, NOW);
    expect(all.items.map((i) => i.title).sort()).toEqual(['Expired Intern', 'Machine Learning Intern', 'React Frontend Intern']);
    expect(all.items.find((i) => i.title === 'Expired Intern')).toMatchObject({ deadlinePassed: true, acceptingApplications: false });

    expect((await searchInternships({ q: 'react' }, NOW)).items.map((i) => i.title)).toEqual(['React Frontend Intern']);
    expect((await searchInternships({ skills: 'python' }, NOW)).items.map((i) => i.title)).toEqual(['Machine Learning Intern']);
    expect((await searchInternships({ location: 'alex' }, NOW)).items.map((i) => i.title)).toEqual(['Machine Learning Intern']);
    expect((await searchInternships({ type: 'RESEARCH' }, NOW)).total).toBe(1);
    expect((await searchInternships({ company: suspended.id }, NOW)).total).toBe(0);
    expect((await searchInternships({ sort: 'title' }, NOW)).items[0]!.title).toBe('Expired Intern');
    // Sorting by deadline lists only still-open postings.
    expect((await searchInternships({ sort: 'deadline' }, NOW)).items.every((i) => !i.deadlinePassed)).toBe(true);
    // Hostile input is sanitised, not executed.
    expect((await searchInternships({ location: '.*', q: '$where' }, NOW)).total).toBe(0);
  });

  it('paginates with a bounded page size', async () => {
    const w = await world();
    for (let i = 0; i < 15; i++) {
      await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, title: `Internship number ${i}` });
    }
    const p1 = await searchInternships({ page: '1' }, NOW);
    const p2 = await searchInternships({ page: '2' }, NOW);
    expect(p1.items).toHaveLength(12);
    expect(p2.items).toHaveLength(3);
    expect(p1.pageCount).toBe(2);
  });
});
