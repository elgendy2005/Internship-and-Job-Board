import { Account, Company, User } from '@ijb/api/database';
import {
  authorizeCompanyEmail,
  bootstrapOwnerByEmail,
  loadSessionActor,
  revokeCompanyEmail,
  setUserStatus,
  signInWithIdentity,
  updateSettings,
  type SignInIdentity,
} from '@ijb/api/domain';
import { describe, expect, it } from 'vitest';
import { createCompany, createOffice, createUser, ctxFor } from '../support/fixtures';

const identity = (overrides: Partial<SignInIdentity> = {}): SignInIdentity => ({
  provider: 'google',
  providerAccountId: '100000000000000000001',
  email: 'new.student@example.test',
  emailVerified: true,
  name: 'New Student',
  image: null,
  hostedDomain: null,
  ...overrides,
});

// IJB-5 - User Registration & Login (Google OAuth), integration with MongoDB
describe('sign-in and account resolution (IJB-5)', () => {
  it('registers a first-time Google user as a STUDENT and links exactly one account', async () => {
    const r = await signInWithIdentity(identity());
    expect(r).toMatchObject({ ok: true, role: 'STUDENT', isNewUser: true });
    expect(await User.countDocuments()).toBe(1);
    expect(await Account.countDocuments({ provider: 'google', providerAccountId: '100000000000000000001' })).toBe(1);
  });

  it('signs the same Google account into the same user on later logins', async () => {
    const a = await signInWithIdentity(identity());
    const b = await signInWithIdentity(identity({ name: 'Renamed Student' }));
    expect(a.ok && b.ok && a.userId === b.userId).toBe(true);
    expect(b.ok && b.isNewUser).toBe(false);
    expect((await User.findOne())!.name).toBe('Renamed Student');
  });

  it('never links a different Google account that claims an existing email (no auto-linking)', async () => {
    await signInWithIdentity(identity());
    const attacker = await signInWithIdentity(identity({ providerAccountId: '999999999999999999999' }));
    expect(attacker).toEqual({ ok: false, code: 'ACCOUNT_EXISTS' });
    expect(await Account.countDocuments()).toBe(1);
  });

  it('bootstraps INITIAL_OWNER_EMAIL idempotently and never downgrades the owner', async () => {
    const opts = { initialOwnerEmail: 'Owner@Example.test' };
    const first = await signInWithIdentity(identity({ email: 'owner@example.test' }), opts);
    expect(first).toMatchObject({ ok: true, role: 'OWNER' });
    const again = await signInWithIdentity(identity({ email: 'owner@example.test' }), opts);
    expect(again).toMatchObject({ ok: true, role: 'OWNER' });
    // Even if the env var is later removed, the owner stays owner.
    const later = await signInWithIdentity(identity({ email: 'owner@example.test' }), { initialOwnerEmail: null });
    expect(later).toMatchObject({ ok: true, role: 'OWNER' });
  });

  it('does not bootstrap the owner from an unverified email', async () => {
    const r = await signInWithIdentity(identity({ email: 'owner@example.test', emailVerified: false }), { initialOwnerEmail: 'owner@example.test' });
    expect(r).toMatchObject({ ok: true, role: 'STUDENT', notice: 'UNVERIFIED_EMAIL_PRIVILEGE_SKIPPED' });
  });

  it('grants RECRUITER from a company allowlist only for a verified email (escalation attempt blocked)', async () => {
    const company = await createCompany();
    await Company.updateOne({ _id: company._id }, { $push: { authorizedEmails: { email: 'hr@acme.test', addedBy: company.createdBy } } });

    const unverified = await signInWithIdentity(identity({ email: 'hr@acme.test', emailVerified: false }));
    expect(unverified).toMatchObject({ ok: true, role: 'STUDENT' });
    expect((await User.findOne({ email: 'hr@acme.test' }))!.companyId).toBeNull();

    await User.deleteMany({});
    await Account.deleteMany({});
    const verified = await signInWithIdentity(identity({ email: 'hr@acme.test' }));
    expect(verified).toMatchObject({ ok: true, role: 'RECRUITER' });
    expect(String((await User.findOne({ email: 'hr@acme.test' }))!.companyId)).toBe(company._id.toString());
  });

  it('does not grant recruiter access through a suspended company', async () => {
    const company = await createCompany('Dormant Co', 'INACTIVE');
    await Company.updateOne({ _id: company._id }, { $push: { authorizedEmails: { email: 'hr@dormant.test', addedBy: company.createdBy } } });
    expect(await signInWithIdentity(identity({ email: 'hr@dormant.test' }))).toMatchObject({ ok: true, role: 'STUDENT' });
  });

  it('never grants a privileged role from the university domain', async () => {
    const r = await signInWithIdentity(identity({ email: 'staff@ecu.edu.eg' }));
    expect(r).toMatchObject({ ok: true, role: 'STUDENT' });
    expect((await User.findOne({ email: 'staff@ecu.edu.eg' }))!.university).toBe('Egyptian Chinese University');
  });

  it('refuses sign-in for a suspended user and invalidates their sessions', async () => {
    const owner = await createUser('OWNER');
    const r = await signInWithIdentity(identity());
    if (!r.ok) throw new Error('setup failed');
    expect(await loadSessionActor(r.userId, r.sessionVersion)).not.toBeNull();

    await setUserStatus(ctxFor(owner), { userId: r.userId, status: 'SUSPENDED', reason: 'Testing' });
    expect(await loadSessionActor(r.userId, r.sessionVersion)).toBeNull();
    expect(await signInWithIdentity(identity())).toEqual({ ok: false, code: 'SUSPENDED' });
  });

  it('rejects sessions with a stale sessionVersion or a malformed user id', async () => {
    const r = await signInWithIdentity(identity());
    if (!r.ok) throw new Error('setup failed');
    expect(await loadSessionActor(r.userId, r.sessionVersion + 1)).toBeNull();
    expect(await loadSessionActor('not-an-id', 1)).toBeNull();
    expect(await loadSessionActor({ $ne: null }, 1)).toBeNull();
  });

  it('upgrades and revokes an existing user immediately when the Owner changes the allowlist', async () => {
    const owner = await createUser('OWNER');
    const company = await createCompany();
    const r = await signInWithIdentity(identity({ email: 'recruiter@acme.test' }));
    if (!r.ok) throw new Error('setup failed');

    await authorizeCompanyEmail(ctxFor(owner), company._id.toString(), { email: 'recruiter@acme.test' });
    let user = (await User.findById(r.userId))!;
    expect(user.role).toBe('RECRUITER');
    expect(await loadSessionActor(r.userId, r.sessionVersion)).toBeNull(); // old session ended

    await revokeCompanyEmail(ctxFor(owner), company._id.toString(), { email: 'recruiter@acme.test' });
    user = (await User.findById(r.userId))!;
    expect(user.role).toBe('STUDENT');
    expect(user.companyId).toBeNull();
  });

  it('applies the student access policy configured by the Owner', async () => {
    const owner = await createUser('OWNER');
    await updateSettings(ctxFor(owner), {
      platformName: 'IJB',
      studentAccessPolicy: 'UNIVERSITY_EMAIL',
      universityDomains: [{ domain: 'ecu.edu.eg', name: 'Egyptian Chinese University' }],
    });
    expect(await signInWithIdentity(identity({ email: 'someone@gmail.com' }))).toEqual({ ok: false, code: 'NOT_ALLOWED' });
    expect(await signInWithIdentity(identity({ email: 'student@ecu.edu.eg', providerAccountId: '2' }))).toMatchObject({ ok: true });
  });

  it('bootstrap script promotes an existing user and is idempotent', async () => {
    const r = await signInWithIdentity(identity());
    if (!r.ok) throw new Error('setup failed');
    expect(await bootstrapOwnerByEmail('NEW.student@example.test')).toBe('PROMOTED');
    expect(await bootstrapOwnerByEmail('new.student@example.test')).toBe('ALREADY_OWNER');
    expect(await bootstrapOwnerByEmail('nobody@example.test')).toBe('NOT_FOUND');
    expect((await User.findById(r.userId))!.role).toBe('OWNER');
  });

  it('grants CAREER_OFFICE from an office allowlist', async () => {
    const office = await createOffice();
    office.adminEmails.push({ email: 'advisor@uni.test', addedBy: office.createdBy, addedAt: new Date() });
    await office.save();
    expect(await signInWithIdentity(identity({ email: 'advisor@uni.test' }))).toMatchObject({ ok: true, role: 'CAREER_OFFICE' });
  });
});
