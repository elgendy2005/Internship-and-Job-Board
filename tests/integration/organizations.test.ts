import { Application, AuditLog, CareerOffice, Company, User } from '@ijb/api/database';
import {
  assertCareerOfficeActive,
  assertCompanyActive,
  authorizeCareerOfficeEmail,
  authorizeCompanyEmail,
  createCareerOffice,
  createCompany,
  getCareerOfficeDetail,
  getCompanyDetail,
  getOwnCareerOffice,
  getOwnCompany,
  listActiveCareerOffices,
  listActiveCompanyNames,
  listCareerOffices,
  listCompanies,
  listCompanyOptions,
  revokeCareerOfficeEmail,
  revokeCompanyEmail,
  setCareerOfficeStatus,
  setCompanyStatus,
  updateCareerOffice,
  updateCompany,
} from '@ijb/api/domain';
import { describe, expect, it } from 'vitest';
import { createCompany as insertCompany, createOffice, createUser, ctxFor, insertInternship, world } from '../support/fixtures';

const MISSING_ID = '0123456789abcdef01234567';

const companyInput = (overrides: Record<string, unknown> = {}) => ({
  name: 'Nile Analytics',
  industry: 'Data',
  contactEmail: 'Hello@Nile.test',
  website: 'https://nile.test',
  description: 'Analytics consultancy.',
  contactPhone: '+20 100 000 0000',
  ...overrides,
});

const officeInput = (overrides: Record<string, unknown> = {}) => ({
  name: 'ECU Career Center',
  university: 'Egyptian Chinese University',
  contactEmail: 'Careers@ECU.test',
  ...overrides,
});

async function nonOwners() {
  const w = await world();
  return { w, others: [w.student, w.recruiter, w.officer] };
}

async function insertApplication(opts: { studentId: string; internshipId: string; companyId: string }) {
  return Application.create({ ...opts, cvUrl: 'https://example.com/cv.pdf', status: 'APPLIED', appliedAt: new Date('2026-12-01T10:00:00Z') });
}

// ---------------------------------------------------------------------------
// Companies
// ---------------------------------------------------------------------------

describe('companies: owner-only management', () => {
  it('refuses every company management service to non-owners and anonymous callers', async () => {
    const { w, others } = await nonOwners();
    const id = w.company._id.toString();
    for (const u of others) {
      const ctx = ctxFor(u);
      await expect(listCompanies(ctx)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(listCompanyOptions(ctx)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(getCompanyDetail(ctx, id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(updateCompany(ctx, id, companyInput())).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(setCompanyStatus(ctx, { id, status: 'INACTIVE' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(authorizeCompanyEmail(ctx, id, { email: 'x@nile.test' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(revokeCompanyEmail(ctx, id, { email: 'x@nile.test' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    await expect(listCompanies(ctxFor(null))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect((await Company.findById(id).lean())!.status).toBe('ACTIVE');
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it('creates a company with a normalised view, a slug and an audit entry', async () => {
    const owner = await createUser('OWNER');
    const view = await createCompany(ctxFor(owner), companyInput());
    expect(view).toMatchObject({
      name: 'Nile Analytics',
      slug: 'nile-analytics',
      industry: 'Data',
      contactEmail: 'hello@nile.test',
      website: 'https://nile.test',
      logoUrl: null,
      contactPhone: '+20 100 000 0000',
      description: 'Analytics consultancy.',
      status: 'ACTIVE',
      authorizedEmailCount: 0,
    });
    expect(view.createdAt).toEqual(expect.any(String));
    const stored = await Company.findById(view.id).lean();
    expect(stored!.createdBy.toString()).toBe(owner.id);
    const log = await AuditLog.findOne({ action: 'COMPANY_CREATED' }).lean();
    expect(log).toMatchObject({ actorEmail: owner.email, actorRole: 'OWNER', targetType: 'Company', targetId: view.id, summary: 'Company "Nile Analytics" registered' });
  });

  it('gives companies with the same name distinct, suffixed slugs', async () => {
    const owner = await createUser('OWNER');
    const a = await createCompany(ctxFor(owner), companyInput());
    const b = await createCompany(ctxFor(owner), companyInput());
    const c = await createCompany(ctxFor(owner), companyInput({ name: 'NILE analytics!' }));
    expect([a.slug, b.slug, c.slug]).toEqual(['nile-analytics', 'nile-analytics-2', 'nile-analytics-3']);
  });

  it('keeps Arabic letters in slugs and falls back to "company" when nothing usable is left', async () => {
    const owner = await createUser('OWNER');
    const arabic = await createCompany(ctxFor(owner), companyInput({ name: 'شركة النيل' }));
    expect(arabic.slug).toBe('شركة-النيل');
    const symbols = await createCompany(ctxFor(owner), companyInput({ name: '!!!' }));
    expect(symbols.slug).toBe('company');
    const again = await createCompany(ctxFor(owner), companyInput({ name: '???' }));
    expect(again.slug).toBe('company-2');
  });

  it('never stores two companies with the same slug, even when created concurrently', async () => {
    const owner = await createUser('OWNER');
    const results = await Promise.allSettled([1, 2, 3].map(() => createCompany(ctxFor(owner), companyInput())));
    const created = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(created.length).toBeGreaterThanOrEqual(1);
    for (const f of failed) expect(f.reason).toMatchObject({ code: 'CONFLICT', message: 'A company with this name already exists.' });
    const slugs = (await Company.find({}, { slug: 1 }).lean()).map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toHaveLength(created.length);
  });

  it('rejects invalid company input without writing anything', async () => {
    const owner = await createUser('OWNER');
    await expect(createCompany(ctxFor(owner), { name: 'N', industry: 'D', contactEmail: 'not-an-email' })).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: expect.objectContaining({ name: expect.any(Array), industry: expect.any(Array), contactEmail: expect.any(Array) }),
    });
    await expect(createCompany(ctxFor(owner), companyInput({ website: 'http://localhost/admin' }))).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: expect.objectContaining({ website: expect.any(Array) }),
    });
    expect(await Company.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it('lists companies filtered by name and status, sorted, with recruiter and internship counts', async () => {
    const w = await world();
    const office = w.office._id.toString();
    const alpha = await insertCompany('Alpha Systems');
    const beta = await insertCompany('Beta (Labs)', 'INACTIVE');
    await createUser('RECRUITER', { companyId: alpha._id.toString() });
    await createUser('RECRUITER', { companyId: alpha._id.toString() });
    await insertInternship({ companyId: alpha._id.toString(), careerOfficeId: office, createdBy: w.owner.id });
    await insertInternship({ companyId: alpha._id.toString(), careerOfficeId: office, createdBy: w.owner.id, status: 'PENDING' });
    await insertInternship({ companyId: beta._id.toString(), careerOfficeId: office, createdBy: w.owner.id });

    const all = await listCompanies(ctxFor(w.owner));
    expect(all.total).toBe(3);
    expect(all.items.map((c) => c.name)).toEqual(['Alpha Systems', 'Beta (Labs)', w.company.name]);
    expect(all.items[0]).toMatchObject({ recruiterCount: 2, internshipCount: 2 });
    expect(all.items[1]).toMatchObject({ recruiterCount: 0, internshipCount: 1, status: 'INACTIVE' });
    expect(all.items[2]).toMatchObject({ recruiterCount: 1, internshipCount: 0 });

    const searched = await listCompanies(ctxFor(w.owner), { q: 'alpha' });
    expect(searched.items.map((c) => c.id)).toEqual([alpha._id.toString()]);
    // Regex metacharacters are matched literally, not interpreted.
    expect((await listCompanies(ctxFor(w.owner), { q: '(Labs)' })).items.map((c) => c.name)).toEqual(['Beta (Labs)']);
    expect((await listCompanies(ctxFor(w.owner), { q: '.*' })).total).toBe(0);

    const inactive = await listCompanies(ctxFor(w.owner), { status: 'INACTIVE' });
    expect(inactive.items.map((c) => c.name)).toEqual(['Beta (Labs)']);
  });

  it('paginates the company list 20 per page', async () => {
    const owner = await createUser('OWNER');
    for (let i = 1; i <= 22; i++) await insertCompany(`Company ${String(i).padStart(2, '0')}`);
    const p1 = await listCompanies(ctxFor(owner));
    const p2 = await listCompanies(ctxFor(owner), { page: 2 });
    expect(p1).toMatchObject({ total: 22, page: 1, pageSize: 20, pageCount: 2 });
    expect(p1.items).toHaveLength(20);
    expect(p2.items.map((c) => c.name)).toEqual(['Company 21', 'Company 22']);
  });

  it('offers all companies as options to the owner but only active ones publicly', async () => {
    const owner = await createUser('OWNER');
    const zeta = await insertCompany('Zeta Corp');
    const acme = await insertCompany('Acme Inc');
    const gone = await insertCompany('Gone Ltd', 'INACTIVE');
    expect(await listCompanyOptions(ctxFor(owner))).toEqual([
      { id: acme._id.toString(), name: 'Acme Inc' },
      { id: gone._id.toString(), name: 'Gone Ltd' },
      { id: zeta._id.toString(), name: 'Zeta Corp' },
    ]);
    expect(await listActiveCompanyNames()).toEqual([
      { id: acme._id.toString(), name: 'Acme Inc' },
      { id: zeta._id.toString(), name: 'Zeta Corp' },
    ]);
  });

  it('returns a company detail with emails, recruiters, internships and application count', async () => {
    const w = await world();
    const companyId = w.company._id.toString();
    const ctx = ctxFor(w.owner);
    const registered = await createUser('STUDENT', { email: 'joined@company.test' });
    await authorizeCompanyEmail(ctx, companyId, { email: 'joined@company.test' });
    await authorizeCompanyEmail(ctx, companyId, { email: 'pending@company.test' });
    const posting = await insertInternship({ companyId, careerOfficeId: w.office._id.toString(), createdBy: w.recruiter.id, title: 'ML Intern' });
    await insertApplication({ studentId: w.student.id, internshipId: posting.id, companyId });

    const detail = await getCompanyDetail(ctx, companyId);
    expect(detail.company).toMatchObject({ id: companyId, authorizedEmailCount: 2 });
    expect(detail.authorizedEmails).toEqual([
      { email: 'joined@company.test', addedAt: expect.any(String), user: { id: registered.id, name: registered.name, role: 'RECRUITER' } },
      { email: 'pending@company.test', addedAt: expect.any(String), user: null },
    ]);
    expect(detail.recruiters.map((r) => r.id).sort()).toEqual([w.recruiter.id, registered.id].sort());
    expect(detail.recruiters.find((r) => r.id === w.recruiter.id)).toMatchObject({ email: w.recruiter.email, status: 'ACTIVE', lastLoginAt: null });
    expect(detail.internships).toEqual([
      { id: posting.id, title: 'ML Intern', status: 'APPROVED', deadlineDate: '2027-01-31', applicationCount: 0, createdAt: expect.any(String) },
    ]);
    expect(detail.applicationCount).toBe(1);
  });

  it('validates the id and reports a missing company on detail', async () => {
    const owner = await createUser('OWNER');
    await expect(getCompanyDetail(ctxFor(owner), 'not-an-id')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(getCompanyDetail(ctxFor(owner), MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('updates a company, clearing optional fields that were removed, and audits it', async () => {
    const owner = await createUser('OWNER');
    const created = await createCompany(ctxFor(owner), companyInput({ logoUrl: 'https://nile.test/logo.png' }));
    const updated = await updateCompany(ctxFor(owner), created.id, { name: 'Nile Data', industry: 'Analytics', contactEmail: 'team@nile.test' });
    expect(updated).toMatchObject({ id: created.id, name: 'Nile Data', industry: 'Analytics', website: null, logoUrl: null, contactPhone: null, description: '' });
    expect(updated.slug).toBe('nile-analytics'); // the slug is stable across renames
    const stored = await Company.findById(created.id).lean();
    expect(stored).toMatchObject({ name: 'Nile Data', contactEmail: 'team@nile.test', website: null, logoUrl: null });
    const log = await AuditLog.findOne({ action: 'COMPANY_UPDATED' }).lean();
    expect(log).toMatchObject({ targetId: created.id, summary: 'Company "Nile Data" updated' });
  });

  it('refuses to update a missing company or with invalid data', async () => {
    const owner = await createUser('OWNER');
    const c = await insertCompany('Stable Co');
    await expect(updateCompany(ctxFor(owner), MISSING_ID, companyInput())).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(updateCompany(ctxFor(owner), 'bad', companyInput())).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(updateCompany(ctxFor(owner), c._id.toString(), { name: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await Company.findById(c._id).lean())!.name).toBe('Stable Co');
    expect(await AuditLog.countDocuments({ action: 'COMPANY_UPDATED' })).toBe(0);
  });

  it('suspending a company ends the sessions of its users and is audited; reactivation too', async () => {
    const w = await world();
    const id = w.company._id.toString();
    const otherCompany = await insertCompany();
    const outsider = await createUser('RECRUITER', { companyId: otherCompany._id.toString() });

    const suspended = await setCompanyStatus(ctxFor(w.owner), { id, status: 'INACTIVE' });
    expect(suspended).toMatchObject({ id, status: 'INACTIVE' });
    expect((await Company.findById(id).lean())!.status).toBe('INACTIVE');
    expect((await User.findById(w.recruiter.id).lean())!.sessionVersion).toBe(2);
    expect((await User.findById(outsider.id).lean())!.sessionVersion).toBe(1);
    expect(await AuditLog.findOne({ action: 'COMPANY_STATUS_CHANGED' }).lean()).toMatchObject({
      targetId: id,
      summary: `Company "${w.company.name}" suspended`,
      metadata: { status: 'INACTIVE' },
    });
    await expect(assertCompanyActive(id)).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const reactivated = await setCompanyStatus(ctxFor(w.owner), { id, status: 'ACTIVE' });
    expect(reactivated.status).toBe('ACTIVE');
    expect((await User.findById(w.recruiter.id).lean())!.sessionVersion).toBe(3);
    const summaries = (await AuditLog.find({ action: 'COMPANY_STATUS_CHANGED' }).sort({ at: 1 }).lean()).map((l) => l.summary);
    expect(summaries).toEqual([`Company "${w.company.name}" suspended`, `Company "${w.company.name}" reactivated`]);
    await expect(assertCompanyActive(id)).resolves.toEqual({ name: w.company.name });
  });

  it('rejects an unknown status or a missing company when changing status', async () => {
    const owner = await createUser('OWNER');
    const c = await insertCompany();
    await expect(setCompanyStatus(ctxFor(owner), { id: c._id.toString(), status: 'DELETED' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(setCompanyStatus(ctxFor(owner), { id: MISSING_ID, status: 'INACTIVE' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await Company.findById(c._id).lean())!.status).toBe('ACTIVE');
  });

  it('assertCompanyActive reports a missing company as not found', async () => {
    await expect(assertCompanyActive(MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('companies: authorized recruiter emails', () => {
  it('authorizing an email of a registered verified student makes them a recruiter at once', async () => {
    const owner = await createUser('OWNER');
    const company = await insertCompany('Hiring Co');
    const id = company._id.toString();
    const student = await createUser('STUDENT', { email: 'hr@hiring.test' });

    await authorizeCompanyEmail(ctxFor(owner, new Date('2026-12-07T10:00:00Z')), id, { email: '  HR@Hiring.TEST ' });

    const stored = await Company.findById(id).lean();
    expect(stored!.authorizedEmails).toEqual([expect.objectContaining({ email: 'hr@hiring.test', addedAt: new Date('2026-12-07T10:00:00Z') })]);
    expect(stored!.authorizedEmails[0]!.addedBy.toString()).toBe(owner.id);
    const user = await User.findById(student.id).lean();
    expect(user).toMatchObject({ role: 'RECRUITER', roleSource: 'EMAIL_AUTHORIZATION', sessionVersion: 2, careerOfficeId: null });
    expect(user!.companyId!.toString()).toBe(id);
    expect(await AuditLog.findOne({ action: 'COMPANY_EMAIL_AUTHORIZED' }).lean()).toMatchObject({
      targetId: id,
      summary: 'hr@hiring.test authorized as a recruiter for "Hiring Co"',
      metadata: { email: 'hr@hiring.test' },
    });
  });

  it('does not change the role of unverified users, owner-granted users or users of an inactive company', async () => {
    const owner = await createUser('OWNER');
    const active = await insertCompany('Active Co');
    const inactive = await insertCompany('Dormant Co', 'INACTIVE');
    const unverified = await User.create({ email: 'unverified@active.test', emailVerified: false, name: 'Unverified', role: 'STUDENT' });
    const pinned = await createUser('STUDENT', { email: 'pinned@active.test' });
    await User.updateOne({ _id: pinned._id }, { $set: { roleSource: 'ADMIN_GRANT' } });
    const waiting = await createUser('STUDENT', { email: 'waiting@dormant.test' });

    await authorizeCompanyEmail(ctxFor(owner), active._id.toString(), { email: 'unverified@active.test' });
    await authorizeCompanyEmail(ctxFor(owner), active._id.toString(), { email: 'pinned@active.test' });
    await authorizeCompanyEmail(ctxFor(owner), inactive._id.toString(), { email: 'waiting@dormant.test' });

    for (const u of [unverified, pinned, waiting]) {
      expect(await User.findById(u._id).lean()).toMatchObject({ role: 'STUDENT', companyId: null, sessionVersion: 1 });
    }
    expect((await Company.findById(inactive._id).lean())!.authorizedEmails.map((e) => e.email)).toEqual(['waiting@dormant.test']);
    expect(await AuditLog.countDocuments({ action: 'COMPANY_EMAIL_AUTHORIZED' })).toBe(3);
  });

  it('refuses invalid emails, invalid ids and missing companies', async () => {
    const owner = await createUser('OWNER');
    const c = await insertCompany();
    await expect(authorizeCompanyEmail(ctxFor(owner), c._id.toString(), { email: 'nope' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(authorizeCompanyEmail(ctxFor(owner), 'xyz', { email: 'a@b.test' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(authorizeCompanyEmail(ctxFor(owner), MISSING_ID, { email: 'a@b.test' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await Company.findById(c._id).lean())!.authorizedEmails).toHaveLength(0);
  });

  it('refuses an email that already belongs to another company or a career office', async () => {
    const owner = await createUser('OWNER');
    const first = await insertCompany('First Co');
    const second = await insertCompany('Second Co');
    const office = await createOffice('Uni Office');
    await authorizeCompanyEmail(ctxFor(owner), first._id.toString(), { email: 'dup@x.test' });
    await authorizeCareerOfficeEmail(ctxFor(owner), office._id.toString(), { email: 'admin@x.test' });

    await expect(authorizeCompanyEmail(ctxFor(owner), second._id.toString(), { email: 'dup@x.test' })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'dup@x.test is already authorized for the company "First Co".',
    });
    await expect(authorizeCompanyEmail(ctxFor(owner), second._id.toString(), { email: 'admin@x.test' })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'admin@x.test is already an administrator of the career office "Uni Office".',
    });
    expect((await Company.findById(second._id).lean())!.authorizedEmails).toHaveLength(0);
  });

  it('lets exactly one company win when the same email is authorized concurrently', async () => {
    const owner = await createUser('OWNER');
    const companies = await Promise.all([insertCompany('Race A'), insertCompany('Race B'), insertCompany('Race C')]);
    const results = await Promise.allSettled(companies.map((c) => authorizeCompanyEmail(ctxFor(owner), c._id.toString(), { email: 'race@x.test' })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results.filter((x): x is PromiseRejectedResult => x.status === 'rejected')) expect(r.reason).toMatchObject({ code: 'CONFLICT' });
    expect(await Company.countDocuments({ 'authorizedEmails.email': 'race@x.test' })).toBe(1);
  });

  it('revoking an email removes it and demotes the email-derived recruiter immediately', async () => {
    const owner = await createUser('OWNER');
    const company = await insertCompany('Revoke Co');
    const id = company._id.toString();
    const student = await createUser('STUDENT', { email: 'leaver@revoke.test' });
    await authorizeCompanyEmail(ctxFor(owner), id, { email: 'leaver@revoke.test' });
    expect((await User.findById(student.id).lean())!.role).toBe('RECRUITER');

    await revokeCompanyEmail(ctxFor(owner), id, { email: 'LEAVER@revoke.test' });

    expect((await Company.findById(id).lean())!.authorizedEmails).toHaveLength(0);
    expect(await User.findById(student.id).lean()).toMatchObject({ role: 'STUDENT', roleSource: 'DEFAULT', companyId: null, sessionVersion: 3 });
    expect(await AuditLog.findOne({ action: 'COMPANY_EMAIL_REVOKED' }).lean()).toMatchObject({
      targetId: id,
      summary: 'leaver@revoke.test removed from "Revoke Co" (recruiter access revoked)',
      metadata: { email: 'leaver@revoke.test', revokedUsers: 1 },
    });
  });

  it('revoking an email does not touch an owner-granted recruiter with that email', async () => {
    const owner = await createUser('OWNER');
    const company = await insertCompany('Granted Co');
    const id = company._id.toString();
    const recruiter = await createUser('RECRUITER', { companyId: id, email: 'granted@x.test' });
    await authorizeCompanyEmail(ctxFor(owner), id, { email: 'granted@x.test' });
    await revokeCompanyEmail(ctxFor(owner), id, { email: 'granted@x.test' });
    expect(await User.findById(recruiter.id).lean()).toMatchObject({ role: 'RECRUITER', roleSource: 'ADMIN_GRANT', sessionVersion: 1 });
    expect(await AuditLog.findOne({ action: 'COMPANY_EMAIL_REVOKED' }).lean()).toMatchObject({
      summary: 'granted@x.test removed from "Granted Co"',
      metadata: { revokedUsers: 0 },
    });
  });

  it('reports an email that is not authorized for the company as not found', async () => {
    const owner = await createUser('OWNER');
    const a = await insertCompany('A Co');
    const b = await insertCompany('B Co');
    await authorizeCompanyEmail(ctxFor(owner), a._id.toString(), { email: 'only-a@x.test' });
    await expect(revokeCompanyEmail(ctxFor(owner), b._id.toString(), { email: 'only-a@x.test' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(revokeCompanyEmail(ctxFor(owner), a._id.toString(), { email: 'bad' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await Company.findById(a._id).lean())!.authorizedEmails.map((e) => e.email)).toEqual(['only-a@x.test']);
    expect(await AuditLog.countDocuments({ action: 'COMPANY_EMAIL_REVOKED' })).toBe(0);
  });
});

describe('own company (recruiter)', () => {
  it('shows a recruiter their company and teammates only', async () => {
    const w = await world();
    const teammate = await createUser('RECRUITER', { companyId: w.company._id.toString() });
    const other = await insertCompany();
    await createUser('RECRUITER', { companyId: other._id.toString() });

    const own = await getOwnCompany(ctxFor(w.recruiter));
    expect(own.company).toMatchObject({ id: w.company._id.toString(), name: w.company.name });
    expect(own.recruiters.map((r) => r.id).sort()).toEqual([w.recruiter.id, teammate.id].sort());
    expect(own.recruiters.find((r) => r.id === teammate.id)).toEqual({ id: teammate.id, name: teammate.name, email: teammate.email });
  });

  it('is refused to non-recruiters and reports a deleted company as not found', async () => {
    const w = await world();
    for (const u of [w.student, w.officer, w.owner]) await expect(getOwnCompany(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await Company.deleteOne({ _id: w.company._id });
    await expect(getOwnCompany(ctxFor(w.recruiter))).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

// ---------------------------------------------------------------------------
// Career offices
// ---------------------------------------------------------------------------

describe('career offices: owner-only management', () => {
  it('refuses every career office management service to non-owners', async () => {
    const { w, others } = await nonOwners();
    const id = w.office._id.toString();
    for (const u of others) {
      const ctx = ctxFor(u);
      await expect(listCareerOffices(ctx)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(getCareerOfficeDetail(ctx, id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(createCareerOffice(ctx, officeInput())).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(updateCareerOffice(ctx, id, officeInput())).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(setCareerOfficeStatus(ctx, { id, status: 'INACTIVE' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(authorizeCareerOfficeEmail(ctx, id, { email: 'x@uni.test' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(revokeCareerOfficeEmail(ctx, id, { email: 'x@uni.test' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    expect(await CareerOffice.countDocuments()).toBe(1);
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it('creates a career office and audits it', async () => {
    const owner = await createUser('OWNER');
    const view = await createCareerOffice(ctxFor(owner), officeInput({ description: 'Helps students find internships.' }));
    expect(view).toMatchObject({
      name: 'ECU Career Center',
      university: 'Egyptian Chinese University',
      contactEmail: 'careers@ecu.test',
      description: 'Helps students find internships.',
      status: 'ACTIVE',
      adminEmailCount: 0,
    });
    expect((await CareerOffice.findById(view.id).lean())!.createdBy.toString()).toBe(owner.id);
    expect(await AuditLog.findOne({ action: 'CAREER_OFFICE_CREATED' }).lean()).toMatchObject({
      targetType: 'CareerOffice',
      targetId: view.id,
      summary: 'Career office "ECU Career Center" created',
    });
  });

  it('rejects invalid career office input', async () => {
    const owner = await createUser('OWNER');
    await expect(createCareerOffice(ctxFor(owner), { name: 'X', contactEmail: 'bad' })).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: expect.objectContaining({ name: expect.any(Array), university: expect.any(Array), contactEmail: expect.any(Array) }),
    });
    expect(await CareerOffice.countDocuments()).toBe(0);
  });

  it('lists offices filtered and sorted with their pending posting count, and paginates', async () => {
    const w = await world();
    const north = await createOffice('North Campus Office');
    const south = await createOffice('South Campus Office');
    await CareerOffice.updateOne({ _id: south._id }, { $set: { status: 'INACTIVE' } });
    const companyId = w.company._id.toString();
    await insertInternship({ companyId, careerOfficeId: north._id.toString(), createdBy: w.recruiter.id, status: 'PENDING' });
    await insertInternship({ companyId, careerOfficeId: north._id.toString(), createdBy: w.recruiter.id, status: 'PENDING' });
    await insertInternship({ companyId, careerOfficeId: north._id.toString(), createdBy: w.recruiter.id, status: 'APPROVED' });

    const all = await listCareerOffices(ctxFor(w.owner));
    expect(all.total).toBe(3);
    expect(all.items.map((o) => o.name)).toEqual([w.office.name, 'North Campus Office', 'South Campus Office']);
    expect(all.items.find((o) => o.name === 'North Campus Office')).toMatchObject({ pendingCount: 2 });
    expect(all.items.find((o) => o.name === w.office.name)).toMatchObject({ pendingCount: 0 });

    expect((await listCareerOffices(ctxFor(w.owner), { q: 'north' })).items.map((o) => o.id)).toEqual([north._id.toString()]);
    expect((await listCareerOffices(ctxFor(w.owner), { status: 'INACTIVE' })).items.map((o) => o.id)).toEqual([south._id.toString()]);
    const page2 = await listCareerOffices(ctxFor(w.owner), { page: 2 });
    expect(page2).toMatchObject({ page: 2, items: [], total: 3, pageCount: 1 });
  });

  it('lists only active offices for recruiters to submit to', async () => {
    const open = await createOffice('Open Office');
    const closed = await createOffice('Closed Office');
    await CareerOffice.updateOne({ _id: closed._id }, { $set: { status: 'INACTIVE' } });
    expect(await listActiveCareerOffices()).toEqual([{ id: open._id.toString(), name: 'Open Office', university: 'Example University' }]);
  });

  it('returns an office detail with admin emails and posting counts by status', async () => {
    const w = await world();
    const officeId = w.office._id.toString();
    const ctx = ctxFor(w.owner);
    const admin = await createUser('STUDENT', { email: 'dean@uni.test' });
    await authorizeCareerOfficeEmail(ctx, officeId, { email: 'dean@uni.test' });
    await authorizeCareerOfficeEmail(ctx, officeId, { email: 'later@uni.test' });
    const companyId = w.company._id.toString();
    await insertInternship({ companyId, careerOfficeId: officeId, createdBy: w.recruiter.id, status: 'PENDING' });
    await insertInternship({ companyId, careerOfficeId: officeId, createdBy: w.recruiter.id, status: 'APPROVED' });
    await insertInternship({ companyId, careerOfficeId: officeId, createdBy: w.recruiter.id, status: 'APPROVED' });

    const detail = await getCareerOfficeDetail(ctx, officeId);
    expect(detail.office).toMatchObject({ id: officeId, adminEmailCount: 2 });
    expect(detail.adminEmails).toEqual([
      { email: 'dean@uni.test', addedAt: expect.any(String), user: { id: admin.id, name: admin.name, role: 'CAREER_OFFICE' } },
      { email: 'later@uni.test', addedAt: expect.any(String), user: null },
    ]);
    expect(detail.postingCounts).toEqual({ PENDING: 1, APPROVED: 2 });

    await expect(getCareerOfficeDetail(ctx, MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(getCareerOfficeDetail(ctx, '123')).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('updates an office and audits it, refusing missing offices', async () => {
    const owner = await createUser('OWNER');
    const created = await createCareerOffice(ctxFor(owner), officeInput());
    const updated = await updateCareerOffice(ctxFor(owner), created.id, officeInput({ name: 'ECU Careers', description: 'Updated.' }));
    expect(updated).toMatchObject({ id: created.id, name: 'ECU Careers', description: 'Updated.' });
    expect((await CareerOffice.findById(created.id).lean())!.name).toBe('ECU Careers');
    expect(await AuditLog.findOne({ action: 'CAREER_OFFICE_UPDATED' }).lean()).toMatchObject({ targetId: created.id, summary: 'Career office "ECU Careers" updated' });
    await expect(updateCareerOffice(ctxFor(owner), MISSING_ID, officeInput())).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(updateCareerOffice(ctxFor(owner), created.id, { name: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('deactivating an office ends its admins’ sessions, blocks reviews and is audited', async () => {
    const w = await world();
    const id = w.office._id.toString();
    const view = await setCareerOfficeStatus(ctxFor(w.owner), { id, status: 'INACTIVE' });
    expect(view.status).toBe('INACTIVE');
    expect((await User.findById(w.officer.id).lean())!.sessionVersion).toBe(2);
    expect((await User.findById(w.recruiter.id).lean())!.sessionVersion).toBe(1);
    await expect(assertCareerOfficeActive(id)).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await setCareerOfficeStatus(ctxFor(w.owner), { id, status: 'ACTIVE' });
    await expect(assertCareerOfficeActive(id)).resolves.toBeUndefined();
    const logs = await AuditLog.find({ action: 'CAREER_OFFICE_STATUS_CHANGED' }).sort({ at: 1 }).lean();
    expect(logs.map((l) => [l.summary, l.metadata])).toEqual([
      [`Career office "${w.office.name}" deactivated`, { status: 'INACTIVE' }],
      [`Career office "${w.office.name}" activated`, { status: 'ACTIVE' }],
    ]);

    await expect(setCareerOfficeStatus(ctxFor(w.owner), { id: MISSING_ID, status: 'INACTIVE' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(setCareerOfficeStatus(ctxFor(w.owner), { id, status: 'PAUSED' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('assertCareerOfficeActive treats a missing office as inactive', async () => {
    await expect(assertCareerOfficeActive(MISSING_ID)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('career offices: administrator emails', () => {
  it('authorizing an email of a registered student makes them a career office admin at once', async () => {
    const owner = await createUser('OWNER');
    const office = await createOffice('Admin Office');
    const id = office._id.toString();
    const student = await createUser('STUDENT', { email: 'advisor@uni.test' });

    await authorizeCareerOfficeEmail(ctxFor(owner), id, { email: 'Advisor@Uni.test' });

    expect((await CareerOffice.findById(id).lean())!.adminEmails.map((e) => e.email)).toEqual(['advisor@uni.test']);
    const user = await User.findById(student.id).lean();
    expect(user).toMatchObject({ role: 'CAREER_OFFICE', roleSource: 'EMAIL_AUTHORIZATION', companyId: null, sessionVersion: 2 });
    expect(user!.careerOfficeId!.toString()).toBe(id);
    expect(await AuditLog.findOne({ action: 'CAREER_OFFICE_EMAIL_AUTHORIZED' }).lean()).toMatchObject({
      targetId: id,
      summary: 'advisor@uni.test assigned as administrator of "Admin Office"',
      metadata: { email: 'advisor@uni.test' },
    });
  });

  it('does not grant the role while the office is inactive', async () => {
    const owner = await createUser('OWNER');
    const office = await createOffice('Sleeping Office');
    await CareerOffice.updateOne({ _id: office._id }, { $set: { status: 'INACTIVE' } });
    const student = await createUser('STUDENT', { email: 'wait@uni.test' });
    await authorizeCareerOfficeEmail(ctxFor(owner), office._id.toString(), { email: 'wait@uni.test' });
    expect(await User.findById(student.id).lean()).toMatchObject({ role: 'STUDENT', careerOfficeId: null, sessionVersion: 1 });
    expect((await CareerOffice.findById(office._id).lean())!.adminEmails).toHaveLength(1);
  });

  it('refuses missing offices and emails already claimed by a company or another office', async () => {
    const owner = await createUser('OWNER');
    const company = await insertCompany('Claimed Co');
    const a = await createOffice('Office A');
    const b = await createOffice('Office B');
    await authorizeCompanyEmail(ctxFor(owner), company._id.toString(), { email: 'hr@claimed.test' });
    await authorizeCareerOfficeEmail(ctxFor(owner), a._id.toString(), { email: 'admin@a.test' });

    await expect(authorizeCareerOfficeEmail(ctxFor(owner), MISSING_ID, { email: 'new@x.test' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(authorizeCareerOfficeEmail(ctxFor(owner), b._id.toString(), { email: 'hr@claimed.test' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(authorizeCareerOfficeEmail(ctxFor(owner), b._id.toString(), { email: 'admin@a.test' })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'admin@a.test is already an administrator of the career office "Office A".',
    });
    await expect(authorizeCareerOfficeEmail(ctxFor(owner), b._id.toString(), { email: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await CareerOffice.findById(b._id).lean())!.adminEmails).toHaveLength(0);
  });

  it('lets exactly one office win when the same admin email is assigned concurrently', async () => {
    const owner = await createUser('OWNER');
    const offices = await Promise.all([createOffice('Race Office A'), createOffice('Race Office B'), createOffice('Race Office C')]);
    const results = await Promise.allSettled(offices.map((o) => authorizeCareerOfficeEmail(ctxFor(owner), o._id.toString(), { email: 'race@uni.test' })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results.filter((x): x is PromiseRejectedResult => x.status === 'rejected')) expect(r.reason).toMatchObject({ code: 'CONFLICT' });
    expect(await CareerOffice.countDocuments({ 'adminEmails.email': 'race@uni.test' })).toBe(1);
  });

  it('revoking an admin email demotes the email-derived admin and is audited', async () => {
    const owner = await createUser('OWNER');
    const office = await createOffice('Revoke Office');
    const id = office._id.toString();
    const student = await createUser('STUDENT', { email: 'former@uni.test' });
    await authorizeCareerOfficeEmail(ctxFor(owner), id, { email: 'former@uni.test' });

    await revokeCareerOfficeEmail(ctxFor(owner), id, { email: 'former@uni.test' });

    expect((await CareerOffice.findById(id).lean())!.adminEmails).toHaveLength(0);
    expect(await User.findById(student.id).lean()).toMatchObject({ role: 'STUDENT', roleSource: 'DEFAULT', careerOfficeId: null, sessionVersion: 3 });
    expect(await AuditLog.findOne({ action: 'CAREER_OFFICE_EMAIL_REVOKED' }).lean()).toMatchObject({
      targetId: id,
      summary: 'former@uni.test removed as administrator of "Revoke Office"',
      metadata: { email: 'former@uni.test', revokedUsers: 1 },
    });

    await expect(revokeCareerOfficeEmail(ctxFor(owner), id, { email: 'former@uni.test' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await AuditLog.countDocuments({ action: 'CAREER_OFFICE_EMAIL_REVOKED' })).toBe(1);
  });
});

describe('own career office', () => {
  it('returns the officer’s office, null for an owner, and null when the office is gone', async () => {
    const w = await world();
    expect(await getOwnCareerOffice(ctxFor(w.officer))).toMatchObject({ id: w.office._id.toString(), name: w.office.name, status: 'ACTIVE' });
    expect(await getOwnCareerOffice(ctxFor(w.owner))).toBeNull();
    await CareerOffice.deleteOne({ _id: w.office._id });
    expect(await getOwnCareerOffice(ctxFor(w.officer))).toBeNull();
  });

  it('is refused to students and recruiters', async () => {
    const w = await world();
    for (const u of [w.student, w.recruiter]) await expect(getOwnCareerOffice(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
