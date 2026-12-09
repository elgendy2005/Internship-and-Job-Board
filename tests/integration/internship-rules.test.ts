import { AuditLog, CareerOffice, Company, Internship } from '@ijb/api/database';
import {
  createInternship,
  getCompanyInternship,
  getInternshipAsOwner,
  getPublicInternship,
  listAllInternships,
  listCompanyInternships,
  listFeaturedInternships,
  listPublicInternshipsByIds,
  listReviewedInternships,
  makeContext,
  reviewInternship,
  searchInternships,
  setInternshipOpen,
  updateInternship,
} from '@ijb/api/domain';
import { describe, expect, it } from 'vitest';
import { actorOf, createCompany, createOffice, ctxFor, insertInternship, NOW, postingInput, TZ, world } from '../support/fixtures';

const MISSING_ID = '0123456789abcdef01234567';

type World = Awaited<ReturnType<typeof world>>;
const posting = (w: World, extra: Partial<Parameters<typeof insertInternship>[0]> = {}) =>
  insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, ...extra });

describe('recruiter posting management (IJB-6, IJB-7)', () => {
  it('stores compensation and links and renders them in the view', async () => {
    const w = await world();
    const view = await createInternship(
      ctxFor(w.recruiter),
      postingInput(w.office.id, {
        compensation: { amount: '5000', currency: 'egp', period: 'MONTH' },
        links: [{ label: 'Team page', url: 'https://example.com/team' }],
      }),
    );
    expect(view.compensation).toEqual({ amount: 5000, currency: 'EGP', period: 'MONTH' });
    expect(view.links).toEqual([{ label: 'Team page', url: 'https://example.com/team' }]);
    expect(view.careerOffice).toEqual({ id: w.office.id, name: w.office.name });
    expect(view.acceptingApplications).toBe(false); // pending postings never accept applications
    expect(view.daysLeft).toBeGreaterThan(0);
    const audit = await AuditLog.findOne({ action: 'INTERNSHIP_CREATED' }).lean();
    expect(audit).toMatchObject({ targetId: view.id, summary: `"Backend Engineering Intern" submitted for review by ${w.company.name}` });
  });

  it('refuses a posting addressed to an inactive or unknown career office', async () => {
    const w = await world();
    await CareerOffice.updateOne({ _id: w.office._id }, { $set: { status: 'INACTIVE' } });
    await expect(createInternship(ctxFor(w.recruiter), postingInput(w.office.id))).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: { careerOfficeId: ['Choose an active career office.'] },
    });
    await expect(createInternship(ctxFor(w.recruiter), postingInput(MISSING_ID))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await Internship.countDocuments()).toBe(0);
  });

  it('refuses a recruiter actor that is not linked to any company', async () => {
    const w = await world();
    const orphan = makeContext({ ...actorOf(w.recruiter), companyId: null }, { now: NOW, timeZone: TZ });
    await expect(createInternship(orphan, postingInput(w.office.id))).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Your account is not linked to a company.',
    });
  });

  it('editing a PENDING posting keeps it pending without a resubmission event', async () => {
    const w = await world();
    const created = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id));
    const edited = await updateInternship(
      ctxFor(w.recruiter),
      created.id,
      postingInput(w.office.id, { title: 'Backend Intern v2', skills: ['Go', 'Docker'] }),
    );
    expect(edited.status).toBe('PENDING');
    expect(edited.title).toBe('Backend Intern v2');
    expect(edited.reviewHistory?.map((h) => h.decision)).toEqual(['SUBMITTED']);
    const doc = (await Internship.findById(created.id).lean())!;
    expect(doc.skillsNormalized).toEqual(['go', 'docker']);
    const audit = await AuditLog.findOne({ action: 'INTERNSHIP_UPDATED' }).lean();
    expect(audit).toMatchObject({ summary: '"Backend Intern v2" edited', metadata: { previousStatus: 'PENDING' } });
  });

  it('editing a REJECTED posting clears the rejection and resubmits it', async () => {
    const w = await world();
    const created = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id));
    await reviewInternship(ctxFor(w.officer), { internshipId: created.id, decision: 'REJECT', reason: 'Missing weekly hours.' });
    const edited = await updateInternship(ctxFor(w.recruiter), created.id, postingInput(w.office.id));
    expect(edited).toMatchObject({ status: 'PENDING', rejectionReason: null, reviewedAt: null });
    expect(edited.reviewHistory?.map((h) => h.decision)).toEqual(['SUBMITTED', 'REJECTED', 'RESUBMITTED']);
    const audit = await AuditLog.findOne({ action: 'INTERNSHIP_UPDATED' }).lean();
    expect(audit?.summary).toMatch(/resubmitted for review/);
    expect(audit?.metadata).toEqual({ previousStatus: 'REJECTED' });
  });

  it('rejects malformed or unknown ids and invalid edits without changing the posting', async () => {
    const w = await world();
    const created = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id));
    await expect(updateInternship(ctxFor(w.recruiter), 'nope', postingInput(w.office.id))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(updateInternship(ctxFor(w.recruiter), MISSING_ID, postingInput(w.office.id))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(updateInternship(ctxFor(w.recruiter), created.id, postingInput(w.office.id, { positions: 0 }))).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: { positions: expect.any(Array) },
    });
    expect((await Internship.findById(created.id).lean())!.positions).toBe(3);
  });

  it('closes and reopens a posting, auditing both, and scopes it to the company', async () => {
    const w = await world();
    const p = await posting(w, { title: 'Closable posting' });
    await setInternshipOpen(ctxFor(w.recruiter), p.id, false);
    let view = await getCompanyInternship(ctxFor(w.recruiter), p.id);
    expect(view).toMatchObject({ isOpen: false, acceptingApplications: false });

    await setInternshipOpen(ctxFor(w.recruiter), p.id, true);
    view = await getCompanyInternship(ctxFor(w.recruiter), p.id);
    expect(view).toMatchObject({ isOpen: true, acceptingApplications: true });

    const audits = await AuditLog.find({ action: 'INTERNSHIP_CLOSED' }).sort({ at: 1 }).lean();
    expect(audits.map((a) => a.summary)).toEqual(['"Closable posting" closed for applications', '"Closable posting" reopened for applications']);
    expect(audits.map((a) => a.metadata)).toEqual([{ isOpen: false }, { isOpen: true }]);

    const other = await world();
    await expect(setInternshipOpen(ctxFor(other.recruiter), p.id, false)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(setInternshipOpen(ctxFor(w.student), p.id, false)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await Internship.findById(p.id).lean())!.isOpen).toBe(true);
  });

  it('blocks a suspended company from closing its postings', async () => {
    const w = await world();
    const p = await posting(w);
    await Company.updateOne({ _id: w.company._id }, { $set: { status: 'INACTIVE' } });
    await expect(setInternshipOpen(ctxFor(w.recruiter), p.id, false)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(updateInternship(ctxFor(w.recruiter), p.id, postingInput(w.office.id))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it("lists only the company's own postings, filtered by status and paginated", async () => {
    const w = await world();
    const other = await world();
    for (let i = 0; i < 21; i++) await posting(w, { title: `Approved posting ${i}` });
    await posting(w, { title: 'Pending posting', status: 'PENDING' });
    await posting(other, { title: 'Foreign posting' });

    const all = await listCompanyInternships(ctxFor(w.recruiter));
    expect(all).toMatchObject({ total: 22, page: 1, pageSize: 20, pageCount: 2 });
    expect(all.items).toHaveLength(20);
    const page2 = await listCompanyInternships(ctxFor(w.recruiter), { page: 2 });
    expect(page2.items).toHaveLength(2);
    expect([...all.items, ...page2.items].every((i) => i.company.id === w.company.id)).toBe(true);

    const pending = await listCompanyInternships(ctxFor(w.recruiter), { status: 'PENDING' });
    expect(pending.items.map((i) => i.title)).toEqual(['Pending posting']);
    expect(pending.items[0]!.reviewHistory).toBeUndefined(); // list views omit history

    await expect(listCompanyInternships(ctxFor(w.officer))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('getCompanyInternship returns NOT_FOUND for an unknown id', async () => {
    const w = await world();
    await expect(getCompanyInternship(ctxFor(w.recruiter), MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('career office review rules (IJB-11, IJB-15)', () => {
  it('lists reviewed postings in the office scope, newest decision first, with status filter', async () => {
    const w = await world();
    const otherOffice = await createOffice();
    const a = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id, { title: 'First reviewed' }));
    const b = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id, { title: 'Second reviewed' }));
    await createInternship(ctxFor(w.recruiter), postingInput(w.office.id, { title: 'Still pending' }));
    const c = await createInternship(ctxFor(w.recruiter), postingInput(otherOffice.id, { title: 'Other office' }));

    await reviewInternship(ctxFor(w.officer, new Date('2026-12-07T10:00:00Z')), { internshipId: a.id, decision: 'APPROVE' });
    await reviewInternship(ctxFor(w.officer, new Date('2026-12-07T11:00:00Z')), {
      internshipId: b.id,
      decision: 'REJECT',
      reason: 'Please describe the mentorship.',
    });
    await reviewInternship(ctxFor(w.owner), { internshipId: c.id, decision: 'APPROVE' });

    const reviewed = await listReviewedInternships(ctxFor(w.officer));
    expect(reviewed.items.map((i) => i.title)).toEqual(['Second reviewed', 'First reviewed']);
    expect(reviewed.items[0]!.reviewHistory?.map((h) => h.decision)).toEqual(['SUBMITTED', 'REJECTED']);

    const approvedOnly = await listReviewedInternships(ctxFor(w.officer), { status: 'APPROVED' });
    expect(approvedOnly.items.map((i) => i.title)).toEqual(['First reviewed']);

    expect((await listReviewedInternships(ctxFor(w.owner))).total).toBe(3);
    await expect(listReviewedInternships(ctxFor(w.recruiter))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('the owner can review any office; the approval reason is audited', async () => {
    const w = await world();
    const p = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id));
    const approved = await reviewInternship(ctxFor(w.owner), { internshipId: p.id, decision: 'APPROVE', reason: '  Looks great  ' });
    expect(approved).toMatchObject({ status: 'APPROVED', rejectionReason: null, reviewedAt: NOW.toISOString() });
    expect(approved.reviewHistory?.at(-1)).toMatchObject({ decision: 'APPROVED', reason: 'Looks great', actorRole: 'OWNER' });
    const audit = await AuditLog.findOne({ action: 'INTERNSHIP_APPROVED' }).lean();
    expect(audit).toMatchObject({ actorRole: 'OWNER', metadata: { reason: 'Looks great' } });
  });

  it('reports an already decided posting as a conflict and an unknown id as not found', async () => {
    const w = await world();
    const p = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id));
    await reviewInternship(ctxFor(w.officer), { internshipId: p.id, decision: 'APPROVE' });
    await expect(reviewInternship(ctxFor(w.officer), { internshipId: p.id, decision: 'APPROVE' })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'This posting has already been approved.',
    });
    await expect(reviewInternship(ctxFor(w.owner), { internshipId: MISSING_ID, decision: 'APPROVE' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await AuditLog.countDocuments({ action: 'INTERNSHIP_APPROVED' })).toBe(1);
  });

  it('an inactive career office cannot review, even its own postings', async () => {
    const w = await world();
    const p = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id));
    await CareerOffice.updateOne({ _id: w.office._id }, { $set: { status: 'INACTIVE' } });
    await expect(reviewInternship(ctxFor(w.officer), { internshipId: p.id, decision: 'APPROVE' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await Internship.findById(p.id).lean())!.status).toBe('PENDING');
  });

  it('a career office actor without an office is refused', async () => {
    const w = await world();
    const orphanOfficer = makeContext({ ...actorOf(w.officer), careerOfficeId: null }, { now: NOW, timeZone: TZ });
    const p = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id));
    await expect(listReviewedInternships(orphanOfficer)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Your account is not linked to a career office.',
    });
    await expect(reviewInternship(orphanOfficer, { internshipId: p.id, decision: 'APPROVE' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('public discovery rules (IJB-8, IJB-9, IJB-10)', () => {
  it('filters by work arrangement and active company, and takes the first value of repeated params', async () => {
    const w = await world();
    const other = await world();
    await posting(w, { title: 'Remote posting' });
    const onSite = await posting(w, { title: 'On-site posting' });
    await Internship.updateOne({ _id: onSite._id }, { $set: { workArrangement: 'ON_SITE' } });
    await posting(other, { title: 'Other company posting' });

    const remote = await searchInternships({ arrangement: 'REMOTE', company: w.company.id }, NOW);
    expect(remote.items.map((i) => i.title)).toEqual(['Remote posting']);
    expect(remote.params).toMatchObject({ arrangement: 'REMOTE', company: w.company.id, sort: 'newest' });

    const repeated = await searchInternships({ arrangement: ['ON_SITE', 'REMOTE'] }, NOW);
    expect(repeated.items.map((i) => i.title)).toEqual(['On-site posting']);

    // An invalid company id is ignored rather than matching nothing.
    expect((await searchInternships({ company: 'not-an-id' }, NOW)).total).toBe(3);
  });

  it('orders deadline sort soonest first and pages past the end return no items', async () => {
    const w = await world();
    await posting(w, { title: 'Later deadline', deadlineDate: '2027-03-01' });
    await posting(w, { title: 'Sooner deadline', deadlineDate: '2026-12-20' });
    const sorted = await searchInternships({ sort: 'deadline' }, NOW);
    expect(sorted.items.map((i) => i.title)).toEqual(['Sooner deadline', 'Later deadline']);
    expect(sorted.items[0]!.daysLeft).toBe(13);
    const beyond = await searchInternships({ page: '5' }, NOW);
    expect(beyond).toMatchObject({ total: 2, page: 5, items: [] });
  });

  it('getPublicInternship treats malformed ids and suspended companies as not found', async () => {
    const w = await world();
    const p = await posting(w);
    await expect(getPublicInternship('../../etc/passwd', NOW)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await getPublicInternship(p.id, NOW)).id).toBe(p.id);
    await Company.updateOne({ _id: w.company._id }, { $set: { status: 'INACTIVE' } });
    await expect(getPublicInternship(p.id, NOW)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('listPublicInternshipsByIds keeps the given order and drops hidden postings', async () => {
    const w = await world();
    const suspended = await createCompany('Suspended Co', 'INACTIVE');
    const a = await posting(w, { title: 'Posting A' });
    const b = await posting(w, { title: 'Posting B' });
    const pending = await posting(w, { title: 'Pending one', status: 'PENDING' });
    const hidden = await posting(w, { companyId: suspended.id, title: 'Hidden one' });
    expect(await listPublicInternshipsByIds([], NOW)).toEqual([]);
    const list = await listPublicInternshipsByIds([b.id, pending.id, MISSING_ID, hidden.id, a.id], NOW);
    expect(list.map((i) => i.title)).toEqual(['Posting B', 'Posting A']);
  });

  it('features only open, unexpired, approved postings of active companies, capped at 12', async () => {
    const w = await world();
    const suspended = await createCompany('Gone Co', 'INACTIVE');
    for (let i = 0; i < 14; i++) await posting(w, { title: `Featured ${i}` });
    const closed = await posting(w, { title: 'Closed one' });
    await Internship.updateOne({ _id: closed._id }, { $set: { isOpen: false } });
    await posting(w, { title: 'Expired one', deadlineDate: '2026-12-01' });
    await posting(w, { title: 'Pending one', status: 'PENDING' });
    await posting(w, { companyId: suspended.id, title: 'Suspended one' });

    const featured = await listFeaturedInternships(50, NOW);
    expect(featured).toHaveLength(12);
    expect(featured.every((i) => i.title.startsWith('Featured') && i.acceptingApplications)).toBe(true);
    expect(await listFeaturedInternships(3, NOW)).toHaveLength(3);
  });
});

describe('owner oversight of all postings', () => {
  it('lists every posting with status, company and title filters; ignores a malformed company id', async () => {
    const w = await world();
    const other = await world();
    await posting(w, { title: 'Alpha Data Intern' });
    await posting(w, { title: 'Beta Pending Intern', status: 'PENDING' });
    await posting(other, { title: 'Gamma (Rejected) Intern', status: 'REJECTED' });

    const ctx = ctxFor(w.owner);
    expect((await listAllInternships(ctx)).total).toBe(3);
    expect((await listAllInternships(ctx, { status: 'PENDING' })).items.map((i) => i.title)).toEqual(['Beta Pending Intern']);
    expect((await listAllInternships(ctx, { companyId: other.company.id })).items.map((i) => i.title)).toEqual(['Gamma (Rejected) Intern']);
    expect((await listAllInternships(ctx, { companyId: 'bogus' })).total).toBe(3);
    expect((await listAllInternships(ctx, { q: 'alpha' })).items.map((i) => i.title)).toEqual(['Alpha Data Intern']);
    // Regex metacharacters are matched literally.
    expect((await listAllInternships(ctx, { q: '(Rejected)' })).total).toBe(1);
    expect((await listAllInternships(ctx, { q: '.*' })).total).toBe(0);

    for (const u of [w.recruiter, w.officer, w.student]) {
      await expect(listAllInternships(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
  });

  it('opens any posting with its review history, and reports missing ones', async () => {
    const w = await world();
    const created = await createInternship(ctxFor(w.recruiter), postingInput(w.office.id));
    const view = await getInternshipAsOwner(ctxFor(w.owner), created.id);
    expect(view.reviewHistory?.map((h) => h.decision)).toEqual(['SUBMITTED']);
    await expect(getInternshipAsOwner(ctxFor(w.owner), MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getInternshipAsOwner(ctxFor(w.owner), 'xyz')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(getInternshipAsOwner(ctxFor(w.officer), created.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('renders a posting whose company and office were deleted with safe fallbacks', async () => {
    const w = await world();
    const p = await posting(w);
    await Company.deleteOne({ _id: w.company._id });
    await CareerOffice.deleteOne({ _id: w.office._id });
    const view = await getInternshipAsOwner(ctxFor(w.owner), p.id);
    expect(view.company).toEqual({ id: '', name: 'Unknown company', logoUrl: null, website: null, industry: null });
    expect(view.careerOffice).toBeNull();
  });
});
