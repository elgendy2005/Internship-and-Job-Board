import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AuditLog, ChangelogEntry, TeamMember, User } from '@ijb/api/database';
import {
  authorizeCareerOfficeEmail,
  authorizeCompanyEmail,
  changeUserRole,
  createCareerOffice,
  createCompany,
  createEntry,
  getPlatformOverview,
  getPublishedEntry,
  isPublishedImageKey,
  listAuditLogs,
  listPublishedEntries,
  setEntryContributors,
  setEntryPublishState,
  setUserStatus,
  updateOwnProfile,
  uploadEntryImages,
} from '@ijb/api/domain';
import { LocalDiskAdapter, setStorageForTests } from '@ijb/api/storage';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createUser, ctxFor, world } from '../support/fixtures';

const companyInput = { name: 'Nile Analytics', industry: 'Data', contactEmail: 'hello@nile.test', website: 'https://nile.test' };

describe('owner administration and privilege escalation', () => {
  it('rejects every non-owner calling owner services', async () => {
    const w = await world();
    for (const u of [w.student, w.recruiter, w.officer]) {
      await expect(createCompany(ctxFor(u), companyInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(changeUserRole(ctxFor(u), { userId: u.id, role: 'OWNER' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(getPlatformOverview(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(listAuditLogs(ctxFor(u))).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
  });

  it('a user cannot grant themselves a role through the profile form', async () => {
    const student = await createUser('STUDENT');
    await expect(updateOwnProfile(ctxFor(student), { name: 'Sneaky', role: 'OWNER' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(updateOwnProfile(ctxFor(student), { name: 'Sneaky', companyId: '000000000000000000000000' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await User.findById(student.id))!.role).toBe('STUDENT');
    await expect(updateOwnProfile(ctxFor(student), { name: 'Honest Student', defaultCvUrl: 'https://example.com/cv.pdf' })).resolves.toMatchObject({
      name: 'Honest Student',
      role: 'STUDENT',
    });
  });

  it('suspended actors are refused even if their session object claims ACTIVE elsewhere', async () => {
    const owner = await createUser('OWNER');
    const suspended = await createUser('OWNER', { status: 'SUSPENDED' });
    await expect(createCompany(ctxFor(suspended), companyInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(createCompany(ctxFor(owner), companyInput)).resolves.toMatchObject({ name: 'Nile Analytics', status: 'ACTIVE' });
  });

  it('an email can authorize only one organization', async () => {
    const owner = await createUser('OWNER');
    const c = await createCompany(ctxFor(owner), companyInput);
    const o = await createCareerOffice(ctxFor(owner), { name: 'ECU Career Center', university: 'Egyptian Chinese University', contactEmail: 'careers@ecu.test' });
    await authorizeCompanyEmail(ctxFor(owner), c.id, { email: 'HR@nile.test' });
    await expect(authorizeCompanyEmail(ctxFor(owner), c.id, { email: 'hr@nile.test' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(authorizeCareerOfficeEmail(ctxFor(owner), o.id, { email: 'hr@nile.test' })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('protects the last owner and the owner’s own account', async () => {
    const owner = await createUser('OWNER');
    await expect(changeUserRole(ctxFor(owner), { userId: owner.id, role: 'STUDENT' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(setUserStatus(ctxFor(owner), { userId: owner.id, status: 'SUSPENDED' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const second = await createUser('OWNER');
    await changeUserRole(ctxFor(owner), { userId: second.id, role: 'STUDENT' });
    expect((await User.findById(second.id))!.role).toBe('STUDENT');
  });

  it('records actor, action, target and timestamp for sensitive actions', async () => {
    const owner = await createUser('OWNER');
    const student = await createUser('STUDENT');
    const c = await createCompany(ctxFor(owner), companyInput);
    await changeUserRole(ctxFor(owner), { userId: student.id, role: 'RECRUITER', companyId: c.id });
    const log = await AuditLog.findOne({ action: 'USER_ROLE_CHANGED' }).lean();
    expect(log).toMatchObject({ actorEmail: owner.email, targetType: 'User', targetId: student.id });
    expect(log!.at).toBeInstanceOf(Date);
    expect(log!.metadata).toMatchObject({ before: { role: 'STUDENT' }, after: { role: 'RECRUITER' } });
  });

  it('computes the overview from live data', async () => {
    const w = await world();
    const o = await getPlatformOverview(ctxFor(w.owner));
    expect(o.totals).toMatchObject({ users: 4, students: 1, recruiters: 1, careerOfficeAdmins: 1, companies: 1, careerOffices: 1 });
    expect(o.trend).toHaveLength(30);
  });
});

describe('changelog CMS and published-only media', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'ijb-storage-'));
    setStorageForTests(new LocalDiskAdapter(dir));
  });
  afterAll(async () => {
    setStorageForTests(null);
    await rm(dir, { recursive: true, force: true });
  });

  const entryInput = {
    slug: 'google-oauth',
    chapter: 2,
    title: 'Google OAuth authentication',
    date: '2026-12-07',
    sprint: 1,
    category: 'security',
    summary: 'Users sign in with Google; roles come from trusted server-side data.',
    storyIds: ['IJB-5'],
    workStatus: 'completed',
  };

  it('uploads validated screenshots, exposes them only once published, and names downloads meaningfully', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput);
    const png = await sharp({ create: { width: 64, height: 40, channels: 3, background: '#3355ff' } }).png().toBuffer();

    const withImage = await uploadEntryImages(ctxFor(owner), entry.id, [{ buffer: png, filename: 'after.png' }], { type: 'after', caption: 'Sign-in page' });
    const image = withImage.images[0]!;
    expect(image).toMatchObject({ type: 'after', width: 64, height: 40, mime: 'image/png', downloadName: 'IJB-5-google-oauth-after' });

    expect(await getPublishedEntry('google-oauth')).toBeNull(); // drafts are invisible
    expect(await isPublishedImageKey(image.key)).toBe(false);

    await setEntryPublishState(ctxFor(owner), entry.id, 'published');
    expect((await listPublishedEntries()).map((e) => e.slug)).toEqual(['google-oauth']);
    expect(await isPublishedImageKey(image.key)).toBe(true);

    await setEntryPublishState(ctxFor(owner), entry.id, 'archived');
    expect(await isPublishedImageKey(image.key)).toBe(false);
  });

  it('rejects non-image uploads by content, not by file name', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput);
    const fake = Buffer.from('<script>alert(1)</script>');
    await expect(uploadEntryImages(ctxFor(owner), entry.id, [{ buffer: fake, filename: 'evil.png' }])).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await ChangelogEntry.findById(entry.id))!.images).toHaveLength(0);
  });

  it('only the owner manages the changelog, and contributors must be verified team members', async () => {
    const owner = await createUser('OWNER');
    const student = await createUser('STUDENT');
    await expect(createEntry(ctxFor(student), entryInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const entry = await createEntry(ctxFor(owner), entryInput);
    await expect(setEntryContributors(ctxFor(owner), entry.id, [{ memberId: '000000000000000000000000' }])).rejects.toMatchObject({ code: 'VALIDATION' });
    const member = await TeamMember.create({ name: 'Team Member', slug: 'team-member', roles: [{ role: 'Developer', fromSprint: 0 }] });
    const updated = await setEntryContributors(ctxFor(owner), entry.id, [{ memberId: member.id, contribution: 'Implemented the callback' }]);
    expect(updated.contributors).toEqual([expect.objectContaining({ name: 'Team Member', contribution: 'Implemented the callback' })]);
  });
});
