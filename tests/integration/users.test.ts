import { Account, Application, AuditLog, CareerOffice, User } from '@ijb/api/database';
import {
  changeUserRole,
  getOwnProfile,
  getUserDetail,
  listAuditLogs,
  listUsers,
  makeContext,
  setUserStatus,
  updateOwnProfile,
} from '@ijb/api/domain';
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { actorOf, createCompany, createOffice, createUser, ctxFor, insertInternship, TZ, world } from '../support/fixtures';

const MISSING_ID = '0123456789abcdef01234567';

/** Give every user a distinct, increasing createdAt so newest-first ordering is deterministic. */
async function spreadCreatedAt(ids: string[]) {
  for (const [i, id] of ids.entries()) {
    await User.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)) } });
  }
}

describe('user administration (owner)', () => {
  it('refuses user management to every non-owner', async () => {
    const w = await world();
    for (const u of [w.student, w.recruiter, w.officer]) {
      const ctx = ctxFor(u);
      await expect(listUsers(ctx)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(getUserDetail(ctx, w.student.id)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(setUserStatus(ctx, { userId: w.student.id, status: 'SUSPENDED' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    await expect(listUsers(ctxFor(null))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect((await User.findById(w.student.id).lean())!.status).toBe('ACTIVE');
  });

  it('lists users newest first with their company and career office names', async () => {
    const w = await world();
    await spreadCreatedAt([w.owner.id, w.officer.id, w.recruiter.id, w.student.id]);
    const page = await listUsers(ctxFor(w.owner));
    expect(page).toMatchObject({ total: 4, page: 1, pageSize: 25, pageCount: 1 });
    expect(page.items.map((u) => u.id)).toEqual([w.student.id, w.recruiter.id, w.officer.id, w.owner.id]);
    expect(page.items[1]).toMatchObject({
      role: 'RECRUITER',
      roleSource: 'ADMIN_GRANT',
      company: { id: w.company._id.toString(), name: w.company.name },
      careerOffice: null,
    });
    expect(page.items[2]).toMatchObject({ role: 'CAREER_OFFICE', company: null, careerOffice: { id: w.office._id.toString(), name: w.office.name } });
    expect(page.items[0]).toMatchObject({ email: w.student.email, emailVerified: true, image: null, university: null, lastLoginAt: null, status: 'ACTIVE' });
  });

  it('filters users by search text (name or email, literal), role and status', async () => {
    const owner = await createUser('OWNER');
    const alice = await User.create({ email: 'alice@uni.test', emailVerified: true, name: 'Alice Smith', role: 'STUDENT' });
    const bob = await User.create({ email: 'bob.smith@uni.test', emailVerified: true, name: 'Robert', role: 'STUDENT', status: 'SUSPENDED' });
    const ctx = ctxFor(owner);

    expect((await listUsers(ctx, { q: 'SMITH' })).items.map((u) => u.id).sort()).toEqual([alice.id, bob.id].sort());
    expect((await listUsers(ctx, { q: 'bob.smith' })).items.map((u) => u.id)).toEqual([bob.id]);
    expect((await listUsers(ctx, { q: 'b.b' })).total).toBe(0); // "." is not a wildcard
    expect((await listUsers(ctx, { role: 'OWNER' })).items.map((u) => u.id)).toEqual([owner.id]);
    expect((await listUsers(ctx, { status: 'SUSPENDED' })).items.map((u) => u.id)).toEqual([bob.id]);
    expect((await listUsers(ctx, { role: 'STUDENT', status: 'ACTIVE' })).items.map((u) => u.id)).toEqual([alice.id]);
  });

  it('paginates users 25 per page', async () => {
    const owner = await createUser('OWNER');
    for (let i = 0; i < 26; i++) await createUser('STUDENT');
    const p1 = await listUsers(ctxFor(owner));
    const p2 = await listUsers(ctxFor(owner), { page: 2 });
    expect(p1).toMatchObject({ total: 27, pageCount: 2 });
    expect(p1.items).toHaveLength(25);
    expect(p2.items).toHaveLength(2);
    expect(new Set([...p1.items, ...p2.items].map((u) => u.id)).size).toBe(27);
  });

  it('shows a user detail with linked accounts, application count and related activity', async () => {
    const w = await world();
    const ctx = ctxFor(w.owner);
    await Account.create({ userId: w.student._id, provider: 'google', providerAccountId: 'g-123', emailAtLink: w.student.email, hostedDomain: 'uni.test' });
    const posting = await insertInternship({ companyId: w.company._id.toString(), careerOfficeId: w.office._id.toString(), createdBy: w.recruiter.id });
    await Application.create({ studentId: w.student._id, internshipId: posting._id, companyId: w.company._id, cvUrl: 'https://example.com/cv.pdf' });
    await setUserStatus(ctx, { userId: w.student.id, status: 'SUSPENDED', reason: 'Spam' });
    await AuditLog.create({ actorId: w.student._id, actorEmail: w.student.email, actorRole: 'STUDENT', action: 'APPLICATION_SUBMITTED', targetType: 'Application', summary: 'applied', at: new Date('2026-01-01T00:00:00Z') });
    await AuditLog.create({ actorId: w.recruiter._id, actorEmail: w.recruiter.email, action: 'INTERNSHIP_CREATED', targetType: 'Internship', summary: 'unrelated' });

    const detail = await getUserDetail(ctx, w.student.id);
    expect(detail.user).toMatchObject({ id: w.student.id, status: 'SUSPENDED', role: 'STUDENT' });
    expect(detail.accounts).toEqual([{ provider: 'google', linkedAt: expect.any(String), hostedDomain: 'uni.test' }]);
    expect(detail.applicationCount).toBe(1);
    expect(detail.activity.map((a) => a.action)).toEqual(['USER_SUSPENDED', 'APPLICATION_SUBMITTED']);
    expect(detail.activity[0]).toMatchObject({ actorEmail: w.owner.email, summary: `${w.student.email} suspended` });
  });

  it('validates the id and reports a missing user on detail', async () => {
    const owner = await createUser('OWNER');
    await expect(getUserDetail(ctxFor(owner), 'abc')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(getUserDetail(ctxFor(owner), MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('changing roles (owner grant)', () => {
  it('grants a career office role pinned as ADMIN_GRANT, ends sessions and audits before/after', async () => {
    const owner = await createUser('OWNER');
    const office = await createOffice('Grant Office');
    const student = await createUser('STUDENT');
    const view = await changeUserRole(ctxFor(owner), { userId: student.id, role: 'CAREER_OFFICE', careerOfficeId: office._id.toString() });
    expect(view).toMatchObject({ id: student.id, role: 'CAREER_OFFICE', roleSource: 'ADMIN_GRANT', company: null, careerOffice: { id: office._id.toString(), name: 'Grant Office' } });
    expect(await User.findById(student.id).lean()).toMatchObject({ role: 'CAREER_OFFICE', sessionVersion: 2 });
    const log = await AuditLog.findOne({ action: 'USER_ROLE_CHANGED' }).lean();
    expect(log).toMatchObject({
      targetId: student.id,
      summary: `${student.email}: STUDENT -> CAREER_OFFICE`,
      metadata: {
        before: { role: 'STUDENT', companyId: null, careerOfficeId: null },
        after: { role: 'CAREER_OFFICE', companyId: null, careerOfficeId: office._id.toString() },
      },
    });
  });

  it('demoting a recruiter to student clears the company link', async () => {
    const w = await world();
    const view = await changeUserRole(ctxFor(w.owner), { userId: w.recruiter.id, role: 'STUDENT' });
    expect(view).toMatchObject({ role: 'STUDENT', company: null, careerOffice: null });
    expect(await User.findById(w.recruiter.id).lean()).toMatchObject({ role: 'STUDENT', companyId: null, roleSource: 'ADMIN_GRANT' });
    expect((await AuditLog.findOne({ action: 'USER_ROLE_CHANGED' }).lean())!.metadata).toMatchObject({
      before: { role: 'RECRUITER', companyId: w.company._id.toString() },
      after: { role: 'STUDENT', companyId: null },
    });
  });

  it('can promote another user to owner', async () => {
    const owner = await createUser('OWNER');
    const student = await createUser('STUDENT');
    await expect(changeUserRole(ctxFor(owner), { userId: student.id, role: 'OWNER' })).resolves.toMatchObject({ role: 'OWNER' });
    expect(await User.countDocuments({ role: 'OWNER' })).toBe(2);
  });

  it('requires an existing, active organization for recruiter and career office grants', async () => {
    const owner = await createUser('OWNER');
    const student = await createUser('STUDENT');
    const inactiveCompany = await createCompany('Paused Co', 'INACTIVE');
    const inactiveOffice = await createOffice('Paused Office');
    await CareerOffice.updateOne({ _id: inactiveOffice._id }, { $set: { status: 'INACTIVE' } });
    const ctx = ctxFor(owner);

    await expect(changeUserRole(ctx, { userId: student.id, role: 'RECRUITER', companyId: inactiveCompany._id.toString() })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Choose an active company.',
    });
    await expect(changeUserRole(ctx, { userId: student.id, role: 'RECRUITER', companyId: MISSING_ID })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(changeUserRole(ctx, { userId: student.id, role: 'CAREER_OFFICE', careerOfficeId: inactiveOffice._id.toString() })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Choose an active career office.',
    });
    await expect(changeUserRole(ctx, { userId: student.id, role: 'RECRUITER' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(changeUserRole(ctx, { userId: student.id, role: 'ADMIN' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await User.findById(student.id).lean()).toMatchObject({ role: 'STUDENT', sessionVersion: 1 });
    expect(await AuditLog.countDocuments()).toBe(0);
  });

  it('a recruiter grant links the user to the chosen active company', async () => {
    const owner = await createUser('OWNER');
    const company = await createCompany('Grant Co');
    const student = await createUser('STUDENT');
    const view = await changeUserRole(ctxFor(owner), { userId: student.id, role: 'RECRUITER', companyId: company._id.toString() });
    expect(view.company).toEqual({ id: company._id.toString(), name: 'Grant Co' });
    expect((await User.findById(student.id).lean())!.companyId!.toString()).toBe(company._id.toString());
    expect((await User.findById(student.id).lean())!.roleSource).toBe('ADMIN_GRANT');
  });

  it('reports a missing user', async () => {
    const owner = await createUser('OWNER');
    await expect(changeUserRole(ctxFor(owner), { userId: MISSING_ID, role: 'STUDENT' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('suspending and reactivating users (owner)', () => {
  it('suspends with a reason, ends sessions and audits; reactivation clears the reason', async () => {
    const owner = await createUser('OWNER');
    const student = await createUser('STUDENT');
    const ctx = ctxFor(owner);

    const suspended = await setUserStatus(ctx, { userId: student.id, status: 'SUSPENDED', reason: '  Abusive messages  ' });
    expect(suspended).toMatchObject({ id: student.id, status: 'SUSPENDED' });
    expect(await User.findById(student.id).lean()).toMatchObject({ status: 'SUSPENDED', suspendedReason: 'Abusive messages', sessionVersion: 2 });
    expect(await AuditLog.findOne({ action: 'USER_SUSPENDED' }).lean()).toMatchObject({
      targetType: 'User',
      targetId: student.id,
      summary: `${student.email} suspended`,
      metadata: { reason: 'Abusive messages' },
    });
    // A suspended user is locked out of their own profile.
    await expect(getOwnProfile(ctxFor(await User.findById(student.id).orFail()))).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const active = await setUserStatus(ctx, { userId: student.id, status: 'ACTIVE' });
    expect(active.status).toBe('ACTIVE');
    expect(await User.findById(student.id).lean()).toMatchObject({ status: 'ACTIVE', suspendedReason: null, sessionVersion: 3 });
    const reactivation = await AuditLog.findOne({ action: 'USER_REACTIVATED' }).lean();
    expect(reactivation).toMatchObject({ targetId: student.id, summary: `${student.email} reactivated` });
    expect(reactivation!.metadata ?? {}).toEqual({}); // no reason recorded on reactivation
  });

  it('suspending without a reason stores no reason', async () => {
    const owner = await createUser('OWNER');
    const student = await createUser('STUDENT');
    await setUserStatus(ctxFor(owner), { userId: student.id, status: 'SUSPENDED' });
    expect(await User.findById(student.id).lean()).toMatchObject({ status: 'SUSPENDED', suspendedReason: null });
    const log = await AuditLog.findOne({ action: 'USER_SUSPENDED' }).lean();
    expect(log!.summary).toBe(`${student.email} suspended`);
    expect(log!.metadata ?? {}).toEqual({});
  });

  it('never suspends an owner, but a suspended owner can be reactivated', async () => {
    const owner = await createUser('OWNER');
    const other = await createUser('OWNER');
    await expect(setUserStatus(ctxFor(owner), { userId: other.id, status: 'SUSPENDED' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await User.findById(other.id).lean())!.status).toBe('ACTIVE');

    const suspendedOwner = await createUser('OWNER', { status: 'SUSPENDED' });
    await expect(setUserStatus(ctxFor(owner), { userId: suspendedOwner.id, status: 'ACTIVE' })).resolves.toMatchObject({ status: 'ACTIVE' });
  });

  it('reports a missing user and rejects invalid input', async () => {
    const owner = await createUser('OWNER');
    const student = await createUser('STUDENT');
    await expect(setUserStatus(ctxFor(owner), { userId: MISSING_ID, status: 'SUSPENDED' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(setUserStatus(ctxFor(owner), { userId: student.id, status: 'BANNED' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(setUserStatus(ctxFor(owner), { userId: student.id, status: 'SUSPENDED', reason: 'x'.repeat(501) })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await User.findById(student.id).lean())!.status).toBe('ACTIVE');
  });
});

describe('own profile', () => {
  it('returns the signed-in user’s profile including organization and profile fields', async () => {
    const w = await world();
    await User.updateOne({ _id: w.recruiter._id }, { $set: { headline: 'Talent lead', defaultCvUrl: 'https://example.com/me.pdf' } });
    const profile = await getOwnProfile(ctxFor(w.recruiter));
    expect(profile).toMatchObject({
      id: w.recruiter.id,
      email: w.recruiter.email,
      role: 'RECRUITER',
      company: { id: w.company._id.toString(), name: w.company.name },
      headline: 'Talent lead',
      defaultCvUrl: 'https://example.com/me.pdf',
    });
    expect(await getOwnProfile(ctxFor(w.student))).toMatchObject({ headline: null, defaultCvUrl: null, company: null });
  });

  it('requires a signed-in, existing user', async () => {
    await expect(getOwnProfile(ctxFor(null))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect(updateOwnProfile(ctxFor(null), { name: 'Ghost' })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    const student = await createUser('STUDENT');
    const ctx = makeContext(actorOf(student), { timeZone: TZ });
    await User.deleteOne({ _id: student._id });
    await expect(getOwnProfile(ctx)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('updates name, headline and default CV, and clears blank optional fields', async () => {
    const student = await createUser('STUDENT');
    const ctx = ctxFor(student);
    const updated = await updateOwnProfile(ctx, { name: '  Mona Ali ', headline: 'CS junior', defaultCvUrl: 'https://example.com/cv.pdf' });
    expect(updated).toMatchObject({ name: 'Mona Ali', headline: 'CS junior', defaultCvUrl: 'https://example.com/cv.pdf', role: 'STUDENT' });

    const cleared = await updateOwnProfile(ctx, { name: 'Mona Ali', headline: '', defaultCvUrl: '' });
    expect(cleared).toMatchObject({ headline: null, defaultCvUrl: null });
    expect(await User.findById(student.id).lean()).toMatchObject({ name: 'Mona Ali', headline: null, defaultCvUrl: null });
  });

  it('rejects short names, unsafe CV links and forbidden fields without saving', async () => {
    const student = await createUser('STUDENT');
    const ctx = ctxFor(student);
    await expect(updateOwnProfile(ctx, { name: 'M' })).rejects.toMatchObject({ code: 'VALIDATION', fieldErrors: expect.objectContaining({ name: expect.any(Array) }) });
    await expect(updateOwnProfile(ctx, { name: 'Mona', defaultCvUrl: 'http://127.0.0.1/cv.pdf' })).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: expect.objectContaining({ defaultCvUrl: expect.any(Array) }),
    });
    await expect(updateOwnProfile(ctx, { name: 'Mona', email: 'owner@x.test' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await User.findById(student.id).lean()).toMatchObject({ name: student.name, email: student.email, defaultCvUrl: null });
  });
});

describe('audit log listing (owner)', () => {
  async function seedLogs() {
    const base = Date.UTC(2026, 11, 1);
    await AuditLog.create([
      { actorEmail: 'owner@x.test', actorRole: 'OWNER', action: 'COMPANY_CREATED', targetType: 'Company', targetId: 'c1', summary: 'Company "Acme" registered', metadata: { a: 1 }, at: new Date(base + 1000) },
      { actorEmail: 'owner@x.test', actorRole: 'OWNER', action: 'USER_SUSPENDED', targetType: 'User', targetId: 'u1', summary: 'bob@x.test suspended', at: new Date(base + 2000) },
      { action: 'SETTINGS_UPDATED', targetType: 'Settings', summary: 'Nightly job adjusted settings', at: new Date(base + 3000) },
    ]);
  }

  it('is refused to non-owners', async () => {
    const w = await world();
    for (const u of [w.student, w.recruiter, w.officer]) await expect(listAuditLogs(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('lists entries newest first, mapping system actors and defaults', async () => {
    const owner = await createUser('OWNER');
    await seedLogs();
    const page = await listAuditLogs(ctxFor(owner));
    expect(page).toMatchObject({ total: 3, pageSize: 50, pageCount: 1 });
    expect(page.items.map((l) => l.action)).toEqual(['SETTINGS_UPDATED', 'USER_SUSPENDED', 'COMPANY_CREATED']);
    expect(page.items[0]).toMatchObject({ actorEmail: 'system', actorRole: null, targetId: null, metadata: {}, at: '2026-12-01T00:00:03.000Z' });
    expect(page.items[2]).toMatchObject({ actorEmail: 'owner@x.test', actorRole: 'OWNER', targetType: 'Company', targetId: 'c1', metadata: { a: 1 } });
  });

  it('filters by a known action, ignores unknown actions and searches actor email or summary literally', async () => {
    const owner = await createUser('OWNER');
    await seedLogs();
    const ctx = ctxFor(owner);
    expect((await listAuditLogs(ctx, { action: 'USER_SUSPENDED' })).items.map((l) => l.targetId)).toEqual(['u1']);
    expect((await listAuditLogs(ctx, { action: 'DROP_DATABASE' })).total).toBe(3);
    expect((await listAuditLogs(ctx, { q: 'OWNER@X' })).total).toBe(2);
    expect((await listAuditLogs(ctx, { q: '"acme"' })).items.map((l) => l.action)).toEqual(['COMPANY_CREATED']);
    expect((await listAuditLogs(ctx, { q: 'nightly' })).items.map((l) => l.action)).toEqual(['SETTINGS_UPDATED']);
    expect((await listAuditLogs(ctx, { q: '.*' })).total).toBe(0);
    expect((await listAuditLogs(ctx, { action: 'COMPANY_CREATED', q: 'bob' })).total).toBe(0);
  });

  it('paginates 50 entries per page', async () => {
    const owner = await createUser('OWNER');
    await AuditLog.create(
      Array.from({ length: 52 }, (_, i) => ({ action: 'COMPANY_UPDATED' as const, targetType: 'Company', summary: `update ${i}`, at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)) })),
    );
    const p2 = await listAuditLogs(ctxFor(owner), { page: 2 });
    expect(p2).toMatchObject({ total: 52, page: 2, pageCount: 2 });
    expect(p2.items.map((l) => l.summary)).toEqual(['update 1', 'update 0']);
  });
});
