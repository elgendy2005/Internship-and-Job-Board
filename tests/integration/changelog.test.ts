import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AuditLog, ChangelogEntry, TeamMember } from '@ijb/api/database';
import {
  createEntry,
  downloadNameFor,
  fileNameFor,
  getEntryForEdit,
  getPublishedEntry,
  isPublishedImageKey,
  listAllEntries,
  listPublishedEntries,
  listTeamMembers,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_ENTRY,
  processUpload,
  readImageBytes,
  removeEntryImage,
  reorderEntryImages,
  setEntryContributors,
  setEntryPublishState,
  updateEntry,
  updateEntryImage,
  updateTeamMember,
  uploadEntryImages,
} from '@ijb/api/domain';
import { getStorage, LocalDiskAdapter, setStorageForTests } from '@ijb/api/storage';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createUser, ctxFor, NOW, world } from '../support/fixtures';

const MISSING_ID = '000000000000000000000000';

const entryInput = (overrides: Record<string, unknown> = {}) => ({
  slug: 'google-oauth',
  chapter: 2,
  title: 'Google OAuth authentication',
  date: '2026-12-07',
  sprint: 1,
  category: 'security',
  summary: 'Users sign in with Google; roles come from trusted server-side data.',
  storyIds: ['IJB-5'],
  workStatus: 'completed',
  ...overrides,
});

const png = (width = 64, height = 40) => sharp({ create: { width, height, channels: 3, background: '#3355ff' } }).png().toBuffer();
const jpeg = (width = 40, height = 20) => sharp({ create: { width, height, channels: 3, background: '#ff8800' } }).jpeg().toBuffer();
const webp = (width = 30, height = 30) => sharp({ create: { width, height, channels: 3, background: '#00aa44' } }).webp().toBuffer();

/** A stored image sub-document as the import script / CMS would write it. */
const storedImage = (key: string, order: number, extra: Record<string, unknown> = {}) => ({
  key,
  origin: 'storage',
  type: 'gallery',
  order,
  width: 10,
  height: 10,
  mime: 'image/png',
  size: 100,
  ...extra,
});

/** Insert an entry directly through the model (as the import script does), bypassing the CMS form. */
const insertEntry = (doc: Record<string, unknown>) => new ChangelogEntry(doc).save();

let storageDir: string;

beforeAll(async () => {
  storageDir = await mkdtemp(path.join(os.tmpdir(), 'ijb-changelog-storage-'));
  setStorageForTests(new LocalDiskAdapter(storageDir));
});
beforeEach(async () => {
  // The database is emptied before each test; keep the storage directory in step.
  await rm(path.join(storageDir, 'changelog'), { recursive: true, force: true });
});
afterAll(async () => {
  setStorageForTests(null);
  await rm(storageDir, { recursive: true, force: true });
});

async function storedFiles(slug: string): Promise<string[]> {
  return readdir(path.join(storageDir, 'changelog', slug)).catch(() => []);
}

describe('changelog CMS permissions', () => {
  it('refuses every CMS operation to non-owners, anonymous users and suspended owners', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput());
    const member = await TeamMember.create({ name: 'Member', slug: 'member', roles: [{ role: 'Developer', fromSprint: 0 }] });
    const image = await png();
    const w = await world();

    const actors = [
      { ctx: ctxFor(null), code: 'UNAUTHENTICATED' },
      { ctx: ctxFor(w.student), code: 'FORBIDDEN' },
      { ctx: ctxFor(w.recruiter), code: 'FORBIDDEN' },
      { ctx: ctxFor(w.officer), code: 'FORBIDDEN' },
      { ctx: ctxFor(await createUser('OWNER', { status: 'SUSPENDED' })), code: 'FORBIDDEN' },
    ];
    for (const { ctx, code } of actors) {
      const calls = [
        listAllEntries(ctx),
        getEntryForEdit(ctx, entry.id),
        createEntry(ctx, entryInput({ slug: 'sneaky' })),
        updateEntry(ctx, entry.id, entryInput({ title: 'Hijacked title' })),
        setEntryPublishState(ctx, entry.id, 'published'),
        uploadEntryImages(ctx, entry.id, [{ buffer: image, filename: 'x.png' }], { type: 'after' }),
        updateEntryImage(ctx, entry.id, MISSING_ID, { type: 'after' }),
        reorderEntryImages(ctx, entry.id, []),
        removeEntryImage(ctx, entry.id, MISSING_ID),
        setEntryContributors(ctx, entry.id, [{ memberId: member.id }]),
        updateTeamMember(ctx, member.id, { name: 'Renamed', roles: [{ role: 'Hacker', fromSprint: 1 }] }),
      ];
      for (const call of calls) await expect(call).rejects.toMatchObject({ code });
    }

    const stored = await ChangelogEntry.findById(entry.id).lean();
    expect(stored).toMatchObject({ title: 'Google OAuth authentication', publishState: 'draft', images: [], contributors: [] });
    expect(await ChangelogEntry.countDocuments()).toBe(1);
    expect((await TeamMember.findById(member.id).lean())!.name).toBe('Member');
    expect(await storedFiles('google-oauth')).toEqual([]);
  });
});

describe('creating and editing entries', () => {
  it('creates a CMS draft with defaults, normalises the slug and records an audit entry', async () => {
    const owner = await createUser('OWNER');
    const created = await createEntry(ctxFor(owner), entryInput({ slug: '  Google-OAuth ', links: [{ kind: 'pr', label: 'PR #12', url: 'https://github.com/org/repo/pull/12' }] }));
    expect(created).toMatchObject({
      slug: 'google-oauth',
      origin: 'cms',
      publishState: 'draft',
      publishedAt: null,
      tagline: '',
      problem: '',
      dateIsVerified: false,
      contributors: [],
      images: [],
      links: [{ kind: 'pr', label: 'PR #12', url: 'https://github.com/org/repo/pull/12' }],
    });
    const doc = await ChangelogEntry.findById(created.id).lean();
    expect(doc!.updatedBy!.toString()).toBe(owner.id);
    const log = await AuditLog.findOne({ action: 'CHANGELOG_ENTRY_CREATED' }).lean();
    expect(log).toMatchObject({ actorEmail: owner.email, targetType: 'ChangelogEntry', targetId: created.id });
  });

  it('rejects invalid input with field errors and duplicate slugs as a slug error', async () => {
    const owner = await createUser('OWNER');
    await expect(createEntry(ctxFor(owner), entryInput({ slug: 'Bad Slug!', storyIds: ['JIRA-1'], category: 'misc' }))).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: expect.objectContaining({ slug: expect.any(Array), 'storyIds.0': expect.any(Array), category: expect.any(Array) }),
    });
    await createEntry(ctxFor(owner), entryInput());
    await expect(createEntry(ctxFor(owner), entryInput({ title: 'Another title' }))).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: { slug: ['This slug is already used by another entry.'] },
    });
    expect(await ChangelogEntry.countDocuments()).toBe(1);
  });

  it('accepts every committed content/entries file and lists them in chapter order', async () => {
    const owner = await createUser('OWNER');
    const dir = path.resolve('content/entries');
    const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort().reverse(); // insert out of order
    expect(files.length).toBeGreaterThan(0);
    const expected: { slug: string; chapter: number }[] = [];
    for (const f of files) {
      const raw = JSON.parse(await readFile(path.join(dir, f), 'utf8')) as { slug: string; chapter: number };
      const created = await createEntry(ctxFor(owner), raw);
      expect(created.slug).toBe(raw.slug);
      expect(created.images).toEqual([]); // images in the JSON are imported separately, never through the CMS form
      expected.push({ slug: raw.slug, chapter: raw.chapter });
    }
    const listed = await listAllEntries(ctxFor(owner));
    expected.sort((a, b) => a.chapter - b.chapter);
    expect(listed.map((e) => e.slug)).toEqual(expected.map((e) => e.slug));
  });

  it('updates an entry, keeps slugs unique and reports missing or malformed ids', async () => {
    const owner = await createUser('OWNER');
    const a = await createEntry(ctxFor(owner), entryInput());
    await createEntry(ctxFor(owner), entryInput({ slug: 'owner-dashboard', chapter: 3 }));

    const updated = await updateEntry(ctxFor(owner), a.id, entryInput({ title: 'Signing in with Google', tagline: 'Who are you?', workStatus: 'verified' }));
    expect(updated).toMatchObject({ id: a.id, title: 'Signing in with Google', tagline: 'Who are you?', workStatus: 'verified' });
    expect((await ChangelogEntry.findById(a.id).lean())!.title).toBe('Signing in with Google');
    expect(await AuditLog.countDocuments({ action: 'CHANGELOG_ENTRY_UPDATED', targetId: a.id })).toBe(1);

    await expect(updateEntry(ctxFor(owner), a.id, entryInput({ slug: 'owner-dashboard' }))).rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: { slug: ['This slug is already used by another entry.'] },
    });
    expect((await ChangelogEntry.findById(a.id).lean())!.slug).toBe('google-oauth');

    await expect(updateEntry(ctxFor(owner), MISSING_ID, entryInput({ slug: 'new-slug' }))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(updateEntry(ctxFor(owner), 'not-an-id', entryInput())).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(updateEntry(ctxFor(owner), a.id, { ...entryInput(), summary: 'short' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(getEntryForEdit(ctxFor(owner), MISSING_ID)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Entry not found.' });
    await expect(getEntryForEdit(ctxFor(owner), 'abc')).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('publishing workflow and public reads', () => {
  it('stamps publishedAt with the context clock and audits each transition with the right action', async () => {
    const owner = await createUser('OWNER');
    const e = await createEntry(ctxFor(owner), entryInput());

    const published = await setEntryPublishState(ctxFor(owner), e.id, 'published');
    expect(published).toMatchObject({ publishState: 'published', publishedAt: NOW.toISOString() });

    const later = new Date(NOW.getTime() + 86_400_000);
    const archived = await setEntryPublishState(ctxFor(owner, later), e.id, 'archived');
    expect(archived).toMatchObject({ publishState: 'archived', publishedAt: NOW.toISOString() }); // first publication date kept

    const draft = await setEntryPublishState(ctxFor(owner), e.id, 'draft');
    expect(draft.publishState).toBe('draft');

    const actions = (await AuditLog.find({ targetId: e.id }).sort({ at: 1, _id: 1 }).lean()).map((l) => l.action);
    expect(actions).toEqual(['CHANGELOG_ENTRY_CREATED', 'CHANGELOG_ENTRY_PUBLISHED', 'CHANGELOG_ENTRY_ARCHIVED', 'CHANGELOG_ENTRY_UPDATED']);

    await expect(setEntryPublishState(ctxFor(owner), e.id, 'live')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(setEntryPublishState(ctxFor(owner), MISSING_ID, 'published')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await ChangelogEntry.findById(e.id).lean())!.publishState).toBe('draft');
  });

  it('serves only published entries, ordered by chapter then date, and filters the owner list by state', async () => {
    const owner = await createUser('OWNER');
    const ctx = ctxFor(owner);
    const late = await createEntry(ctx, entryInput({ slug: 'late', chapter: 5, date: '2026-12-09' }));
    const early = await createEntry(ctx, entryInput({ slug: 'early', chapter: 5, date: '2026-12-01' }));
    const first = await createEntry(ctx, entryInput({ slug: 'first', chapter: 1, date: '2026-12-20' }));
    const hidden = await createEntry(ctx, entryInput({ slug: 'hidden', chapter: 0 }));
    const old = await createEntry(ctx, entryInput({ slug: 'old', chapter: 2 }));
    for (const e of [late, early, first, old]) await setEntryPublishState(ctx, e.id, 'published');
    await setEntryPublishState(ctx, old.id, 'archived');

    expect((await listPublishedEntries()).map((e) => e.slug)).toEqual(['first', 'early', 'late']);
    expect((await listAllEntries(ctx)).map((e) => e.slug)).toEqual(['hidden', 'first', 'old', 'early', 'late']);
    expect((await listAllEntries(ctx, { publishState: 'draft' })).map((e) => e.id)).toEqual([hidden.id]);
    expect((await listAllEntries(ctx, { publishState: 'archived' })).map((e) => e.id)).toEqual([old.id]);

    expect(await getPublishedEntry('early')).toMatchObject({ id: early.id, publishState: 'published' });
    expect(await getPublishedEntry('hidden')).toBeNull();
    expect(await getPublishedEntry('old')).toBeNull();
    expect(await getPublishedEntry('does-not-exist')).toBeNull();
    for (const bad of ['', 'Early', '../early', 'early?x=1', 'a'.repeat(81)]) expect(await getPublishedEntry(bad)).toBeNull();
  });

  it('builds the public view: image order, per-type download names, alt fallbacks, contributors and links', async () => {
    const owner = await createUser('OWNER');
    const kept = await TeamMember.create({ name: 'Kept Member', slug: 'kept', roles: [{ role: 'Developer', fromSprint: 0 }] });
    const gone = await TeamMember.create({ name: 'Gone Member', slug: 'gone', roles: [{ role: 'Tester', fromSprint: 1 }] });
    const doc = await insertEntry({
      ...entryInput({ slug: 'view-check', storyIds: ['IJB-9'] }),
      publishState: 'published',
      origin: 'static',
      images: [
        storedImage('changelog/v/c.png', 2, { type: 'after', caption: '', alt: '' }),
        storedImage('changelog/v/a.png', 0, { type: 'after', caption: 'First after', alt: 'Alt text' }),
        storedImage('changelog/v/b.png', 1, { type: 'before', caption: 'The before shot', alt: '', downloadName: 'custom-name' }),
        storedImage('changelog/v/d.jpg', 3, { type: 'after', origin: 'public', mime: 'image/jpeg', source: 'Sprint 0 board' }),
      ],
      contributors: [
        { memberId: kept._id, contribution: 'Built it', verifiedBy: owner._id, verifiedAt: NOW },
        { memberId: gone._id, verifiedBy: owner._id },
      ],
      links: [{ kind: 'commit', url: 'https://github.com/org/repo/commit/abc' }, { label: 'Doc only' }],
    });
    await gone.deleteOne();

    const v = (await getPublishedEntry('view-check'))!;
    expect(v.origin).toBe('static');
    expect(v.images.map((i) => [i.key, i.downloadName])).toEqual([
      ['changelog/v/a.png', 'IJB-9-view-check-after'],
      ['changelog/v/b.png', 'custom-name'],
      ['changelog/v/c.png', 'IJB-9-view-check-after-2'],
      ['changelog/v/d.jpg', 'IJB-9-view-check-after-3'],
    ]);
    expect(v.images.map((i) => i.alt)).toEqual(['Alt text', 'The before shot', 'Google OAuth authentication', 'Google OAuth authentication']);
    expect(v.images[3]).toMatchObject({ origin: 'public', mime: 'image/jpeg', source: 'Sprint 0 board', pairId: null });
    expect(v.images[0]!.id).toBe(doc.images.find((i) => i.key === 'changelog/v/a.png')!._id.toString());
    expect(v.contributors).toEqual([
      { memberId: kept.id, name: 'Kept Member', contribution: 'Built it', verifiedAt: NOW.toISOString() },
      { memberId: gone.id, name: 'Unknown member', contribution: '', verifiedAt: expect.any(String) },
    ]);
    expect(v.links).toEqual([
      { kind: 'commit', label: 'https://github.com/org/repo/commit/abc', url: 'https://github.com/org/repo/commit/abc' },
      { kind: 'other', label: 'Doc only', url: '' },
    ]);
  });

  it('isPublishedImageKey only matches storage-origin images of published entries', async () => {
    await insertEntry({
      ...entryInput({ slug: 'pub' }),
      publishState: 'published',
      images: [storedImage('changelog/pub/s.png', 0), storedImage('changelog/pub/p.png', 1, { origin: 'public' })],
    });
    await insertEntry({ ...entryInput({ slug: 'draft' }), images: [storedImage('changelog/draft/s.png', 0)] });
    expect(await isPublishedImageKey('changelog/pub/s.png')).toBe(true);
    expect(await isPublishedImageKey('changelog/pub/p.png')).toBe(false);
    expect(await isPublishedImageKey('changelog/draft/s.png')).toBe(false);
    expect(await isPublishedImageKey('changelog/none.png')).toBe(false);
  });
});

describe('download and file names', () => {
  it('derives names from the story, slug, image type and position', () => {
    expect(downloadNameFor({ slug: 'owner-dashboard', storyIds: ['IJB-3', 'IJB-4'] }, { type: 'before' }, 0)).toBe('IJB-3-owner-dashboard-before');
    expect(downloadNameFor({ slug: 'owner-dashboard', storyIds: [] }, { type: 'final' }, 2)).toBe('owner-dashboard-final-3');
    expect(downloadNameFor({ slug: 'owner-dashboard', storyIds: null }, { type: 'gallery', downloadName: null }, 1)).toBe('owner-dashboard-gallery-2');
    expect(downloadNameFor({ slug: 'x' }, { type: 'after', downloadName: 'Explicit-Name' }, 5)).toBe('Explicit-Name');
  });

  it('maps the MIME type to a file extension, defaulting to png', () => {
    expect(fileNameFor({ downloadName: 'shot', mime: 'image/jpeg' })).toBe('shot.jpg');
    expect(fileNameFor({ downloadName: 'shot', mime: 'image/webp' })).toBe('shot.webp');
    expect(fileNameFor({ downloadName: 'shot', mime: 'image/png' })).toBe('shot.png');
    expect(fileNameFor({ downloadName: 'shot', mime: 'image/gif' })).toBe('shot.png');
  });
});

describe('processUpload', () => {
  it('rejects empty, oversized, non-image and unsupported-format files', async () => {
    await expect(processUpload({ buffer: Buffer.alloc(0), filename: 'empty.png' })).rejects.toMatchObject({ code: 'VALIDATION', message: 'empty.png: the file is empty.' });
    await expect(processUpload({ buffer: Buffer.alloc(MAX_IMAGE_BYTES + 1), filename: 'big.png' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'big.png: images must be 8 MB or smaller.',
    });
    await expect(processUpload({ buffer: Buffer.from('%PDF-1.4 not an image'), filename: 'doc.png' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'doc.png: not a valid image.',
    });
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>');
    await expect(processUpload({ buffer: svg, filename: 'vector.png' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'vector.png: only PNG, JPEG and WebP images are accepted.',
    });
    const gif = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } }).gif().toBuffer();
    await expect(processUpload({ buffer: gif, filename: 'anim.gif' })).rejects.toMatchObject({ message: 'anim.gif: only PNG, JPEG and WebP images are accepted.' });
  });

  it('rejects images wider or taller than 8000 pixels', async () => {
    await expect(processUpload({ buffer: await png(8001, 1), filename: 'wide.png' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'wide.png: image dimensions are not supported.',
    });
    await expect(processUpload({ buffer: await png(1, 8001), filename: 'tall.png' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('re-encodes PNG, JPEG and WebP and reports the detected type, regardless of file name', async () => {
    const p = await processUpload({ buffer: await png(12, 8), filename: 'photo.jpg' });
    expect(p).toMatchObject({ mime: 'image/png', width: 12, height: 8 });
    expect((await sharp(p.data).metadata()).format).toBe('png');

    const w = await processUpload({ buffer: await webp(), filename: 'w.png' });
    expect(w).toMatchObject({ mime: 'image/webp', width: 30, height: 30 });
    expect((await sharp(w.data).metadata()).format).toBe('webp');
  });

  it('applies EXIF orientation and strips EXIF metadata from JPEGs', async () => {
    const source = await sharp(await jpeg(40, 20))
      .withExif({ IFD0: { Copyright: 'Secret location' } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const before = await sharp(source).metadata();
    expect(before.exif).toBeDefined();
    expect(source.includes(Buffer.from('Secret location'))).toBe(true);
    expect(before.orientation).toBe(6);

    const out = await processUpload({ buffer: source, filename: 'phone.jpg' });
    expect(out).toMatchObject({ mime: 'image/jpeg', width: 20, height: 40 });
    const after = await sharp(out.data).metadata();
    expect(after.exif).toBeUndefined();
    expect(after.orientation).toBeUndefined();
    expect(out.data.includes(Buffer.from('Secret location'))).toBe(false);
  });
});

describe('uploading and managing screenshots', () => {
  it('stores validated images, appends them after existing ones and records the upload', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput());

    const first = await uploadEntryImages(ctxFor(owner), entry.id, [{ buffer: await png(), filename: 'Sign-in Page.PNG' }], { type: 'before', pairId: 'login' });
    const second = await uploadEntryImages(
      ctxFor(owner),
      entry.id,
      [
        { buffer: await jpeg(), filename: 'after.jpeg' },
        { buffer: await webp(), filename: 'mobile.webp' },
      ],
      { type: 'after', caption: 'Shared caption', alt: 'Shared alt', pairId: 'login' },
    );

    expect(first.images).toHaveLength(1);
    expect(first.images[0]).toMatchObject({ type: 'before', caption: 'Sign-in Page', pairId: 'login', order: 0, origin: 'storage' });
    expect(second.images.map((i) => [i.type, i.order, i.mime, i.caption])).toEqual([
      ['before', 0, 'image/png', 'Sign-in Page'],
      ['after', 1, 'image/jpeg', 'Shared caption'],
      ['after', 2, 'image/webp', 'Shared caption'],
    ]);
    for (const img of second.images) {
      expect(img.key).toMatch(/^changelog\/google-oauth\/[0-9a-f]{16}\.(png|jpg|webp)$/);
      const bytes = await getStorage().get(img.key);
      expect(bytes?.byteLength).toBe(img.size);
      expect(await readImageBytes(img)).toEqual(bytes);
    }
    expect(second.images[1]!.key.endsWith('.jpg')).toBe(true);
    expect((await storedFiles('google-oauth')).sort()).toEqual(second.images.map((i) => path.basename(i.key)).sort());

    const doc = await ChangelogEntry.findById(entry.id).lean();
    expect(doc!.images.every((i) => i.uploadedBy?.toString() === owner.id && i.uploadedAt.getTime() === NOW.getTime())).toBe(true);
    const logs = await AuditLog.find({ action: 'CHANGELOG_IMAGE_UPLOADED', targetId: entry.id }).sort({ at: 1, _id: 1 }).lean();
    expect(logs.map((l) => l.summary)).toEqual([
      '1 screenshot(s) uploaded to "Google OAuth authentication"',
      '2 screenshot(s) uploaded to "Google OAuth authentication"',
    ]);
  });

  it('validates every file before storing any of them', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput());
    await expect(
      uploadEntryImages(ctxFor(owner), entry.id, [
        { buffer: await png(), filename: 'good.png' },
        { buffer: Buffer.from('not an image'), filename: 'bad.png' },
      ], { type: 'after' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'bad.png: not a valid image.' });
    expect(await storedFiles('google-oauth')).toEqual([]);
    expect((await ChangelogEntry.findById(entry.id).lean())!.images).toEqual([]);
  });

  it('rejects empty uploads, unknown entries, bad metadata and too many images', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput());
    const file = { buffer: await png(), filename: 'a.png' };

    await expect(uploadEntryImages(ctxFor(owner), entry.id, [], { type: 'after' })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Choose at least one image.' });
    await expect(uploadEntryImages(ctxFor(owner), MISSING_ID, [file], { type: 'after' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(uploadEntryImages(ctxFor(owner), entry.id, [file], { type: 'thumbnail' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(uploadEntryImages(ctxFor(owner), entry.id, [file], { type: 'after', pairId: 'Not Valid!' })).rejects.toMatchObject({ code: 'VALIDATION' });

    const existing = Array.from({ length: MAX_IMAGES_PER_ENTRY - 1 }, (_, i) => storedImage(`changelog/google-oauth/old-${i}.png`, i));
    await ChangelogEntry.updateOne({ _id: entry.id }, { $push: { images: { $each: existing } } });
    await expect(uploadEntryImages(ctxFor(owner), entry.id, [file, file], { type: 'gallery' })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: `An entry can hold at most ${MAX_IMAGES_PER_ENTRY} images.`,
    });
    const full = await uploadEntryImages(ctxFor(owner), entry.id, [file], { type: 'gallery' });
    expect(full.images).toHaveLength(MAX_IMAGES_PER_ENTRY);
    expect(full.images.at(-1)).toMatchObject({ order: MAX_IMAGES_PER_ENTRY - 1, caption: 'a', type: 'gallery' });
  });

  it('edits image metadata and normalises custom download names', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput());
    const uploaded = await uploadEntryImages(ctxFor(owner), entry.id, [{ buffer: await png(), filename: 'a.png' }], { type: 'before' });
    const imageId = uploaded.images[0]!.id;

    const named = await updateEntryImage(ctxFor(owner), entry.id, imageId, { type: 'final', caption: ' Final screen ', alt: 'Dashboard', pairId: 'dash', downloadName: 'ijb-5-Final-Screen' });
    expect(named.images[0]).toMatchObject({ type: 'final', caption: 'Final screen', alt: 'Dashboard', pairId: 'dash', downloadName: 'IJB-5-final-screen' });

    const reset = await updateEntryImage(ctxFor(owner), entry.id, imageId, { type: 'after', downloadName: '' });
    expect(reset.images[0]).toMatchObject({ type: 'after', caption: '', pairId: null, downloadName: 'IJB-5-google-oauth-after' });
    expect(reset.images[0]!.alt).toBe('Google OAuth authentication');

    await expect(updateEntryImage(ctxFor(owner), entry.id, imageId, { type: 'after', downloadName: 'has spaces' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(updateEntryImage(ctxFor(owner), entry.id, MISSING_ID, { type: 'after' })).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Image not found.' });
    await expect(updateEntryImage(ctxFor(owner), MISSING_ID, imageId, { type: 'after' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(updateEntryImage(ctxFor(owner), entry.id, 'nope', { type: 'after' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await ChangelogEntry.findById(entry.id).lean())!.images[0]).toMatchObject({ type: 'after', downloadName: null });
  });

  it('reorders images, leaving unlisted images where they were', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput());
    const file = async (name: string) => ({ buffer: await png(), filename: name });
    const up = await uploadEntryImages(ctxFor(owner), entry.id, [await file('one.png'), await file('two.png'), await file('three.png')], { type: 'gallery' });
    const [one, two, three] = up.images.map((i) => i.id);

    const reordered = await reorderEntryImages(ctxFor(owner), entry.id, [three, one]);
    // three -> 0, one -> 1, two keeps order 1: ties keep their stored position.
    expect(reordered.images.map((i) => [i.caption, i.order])).toEqual([
      ['three', 0],
      ['one', 1],
      ['two', 1],
    ]);
    const full = await reorderEntryImages(ctxFor(owner), entry.id, [two, three, one]);
    expect(full.images.map((i) => i.caption)).toEqual(['two', 'three', 'one']);

    await expect(reorderEntryImages(ctxFor(owner), entry.id, ['bad-id'])).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(reorderEntryImages(ctxFor(owner), entry.id, 'not-an-array')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(reorderEntryImages(ctxFor(owner), MISSING_ID, [one])).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('removes images, deleting stored bytes only for storage-origin images', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput());
    const up = await uploadEntryImages(ctxFor(owner), entry.id, [{ buffer: await png(), filename: 'stored.png' }], { type: 'after' });
    const stored = up.images[0]!;
    // A public (committed) image whose key also exists in storage: removal must not touch storage.
    await getStorage().put('changelog/public-shot.png', Buffer.from('keep me'), 'image/png');
    await ChangelogEntry.updateOne({ _id: entry.id }, { $push: { images: storedImage('changelog/public-shot.png', 5, { origin: 'public' }) } });
    const publicId = (await getEntryForEdit(ctxFor(owner), entry.id)).images.find((i) => i.origin === 'public')!.id;

    const afterStored = await removeEntryImage(ctxFor(owner), entry.id, stored.id);
    expect(afterStored.images.map((i) => i.id)).toEqual([publicId]);
    expect(await getStorage().exists(stored.key)).toBe(false);

    const afterPublic = await removeEntryImage(ctxFor(owner), entry.id, publicId);
    expect(afterPublic.images).toEqual([]);
    expect((await getStorage().get('changelog/public-shot.png'))!.toString()).toBe('keep me');
    expect(await AuditLog.countDocuments({ action: 'CHANGELOG_IMAGE_REMOVED', targetId: entry.id })).toBe(2);

    await expect(removeEntryImage(ctxFor(owner), entry.id, publicId)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Image not found.' });
    await expect(removeEntryImage(ctxFor(owner), MISSING_ID, publicId)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Entry not found.' });
    await expect(removeEntryImage(ctxFor(owner), entry.id, 'zzz')).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('readImageBytes', () => {
  let publicDir: string;
  let outsideFile: string;
  const previous = process.env.CHANGELOG_PUBLIC_DIR;

  beforeEach(async () => {
    const base = await mkdtemp(path.join(os.tmpdir(), 'ijb-changelog-public-'));
    publicDir = path.join(base, 'public');
    await mkdir(path.join(publicDir, 'changelog', '02'), { recursive: true });
    await writeFile(path.join(publicDir, 'changelog', '02', 'shot.png'), 'committed screenshot');
    outsideFile = path.join(base, 'secret.txt');
    await writeFile(outsideFile, 'do not serve');
    process.env.CHANGELOG_PUBLIC_DIR = publicDir;
  });
  afterEach(async () => {
    if (previous === undefined) delete process.env.CHANGELOG_PUBLIC_DIR;
    else process.env.CHANGELOG_PUBLIC_DIR = previous;
    await rm(path.dirname(publicDir), { recursive: true, force: true });
  });

  it('reads committed public images from CHANGELOG_PUBLIC_DIR', async () => {
    expect((await readImageBytes({ origin: 'public', key: 'changelog/02/shot.png' }))!.toString()).toBe('committed screenshot');
    expect(await readImageBytes({ origin: 'public', key: 'changelog/02/missing.png' })).toBeNull();
  });

  it('never reads outside the public directory', async () => {
    expect(await readImageBytes({ origin: 'public', key: '../secret.txt' })).toBeNull();
    expect(await readImageBytes({ origin: 'public', key: outsideFile })).toBeNull();
    expect(await readImageBytes({ origin: 'public', key: '.' })).toBeNull();
  });

  it('reads storage-origin images through the storage adapter', async () => {
    await getStorage().put('changelog/x/y.png', Buffer.from('stored bytes'), 'image/png');
    expect((await readImageBytes({ origin: 'storage', key: 'changelog/x/y.png' }))!.toString()).toBe('stored bytes');
    expect(await readImageBytes({ origin: 'storage', key: 'changelog/x/missing.png' })).toBeNull();
    await expect(readImageBytes({ origin: 'storage', key: '../escape.png' })).rejects.toThrow('Invalid storage key');
  });
});

describe('contributors and team members', () => {
  it('records verified contributors and rejects unknown members', async () => {
    const owner = await createUser('OWNER');
    const entry = await createEntry(ctxFor(owner), entryInput());
    const a = await TeamMember.create({ name: 'Alpha Dev', slug: 'alpha', roles: [{ role: 'Developer', fromSprint: 0 }] });
    const b = await TeamMember.create({ name: 'Beta Tester', slug: 'beta', roles: [{ role: 'Tester', fromSprint: 0 }] });

    const view = await setEntryContributors(ctxFor(owner), entry.id, [
      { memberId: a.id, contribution: ' Wrote the callback ' },
      { memberId: b.id },
    ]);
    expect(view.contributors).toEqual([
      { memberId: a.id, name: 'Alpha Dev', contribution: 'Wrote the callback', verifiedAt: NOW.toISOString() },
      { memberId: b.id, name: 'Beta Tester', contribution: '', verifiedAt: NOW.toISOString() },
    ]);
    const stored = (await ChangelogEntry.findById(entry.id).lean())!.contributors;
    expect(stored.every((c) => c.verifiedBy.toString() === owner.id)).toBe(true);

    await expect(setEntryContributors(ctxFor(owner), entry.id, [{ memberId: a.id }, { memberId: MISSING_ID }])).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Unknown team member.',
    });
    await expect(setEntryContributors(ctxFor(owner), entry.id, [{ memberId: 'x' }])).rejects.toMatchObject({ code: 'VALIDATION' });
    const tooMany = Array.from({ length: 11 }, () => ({ memberId: a.id }));
    await expect(setEntryContributors(ctxFor(owner), entry.id, tooMany)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await ChangelogEntry.findById(entry.id).lean())!.contributors).toHaveLength(2);

    const cleared = await setEntryContributors(ctxFor(owner), entry.id, []);
    expect(cleared.contributors).toEqual([]);
    await expect(setEntryContributors(ctxFor(owner), MISSING_ID, [])).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('lists team members by order then name', async () => {
    await TeamMember.create({ name: 'Zed', slug: 'zed', order: 1, roles: [{ role: 'Developer', fromSprint: 0 }] });
    await TeamMember.create({ name: 'Amy', slug: 'amy', order: 2, roles: [], githubUsername: 'amy-gh' });
    await TeamMember.create({ name: 'Bob', slug: 'bob', order: 1, roles: [{ role: 'Scrum Master', fromSprint: 3 }] });
    const list = await listTeamMembers();
    expect(list.map((m) => m.name)).toEqual(['Bob', 'Zed', 'Amy']);
    expect(list[0]).toMatchObject({ slug: 'bob', roles: [{ role: 'Scrum Master', fromSprint: 3 }], githubUsername: null });
    expect(list[2]).toMatchObject({ roles: [], githubUsername: 'amy-gh' });
  });

  it('lets the owner update a team member and validates the input', async () => {
    const owner = await createUser('OWNER');
    const m = await TeamMember.create({ name: 'Old Name', slug: 'member', githubUsername: 'old', roles: [{ role: 'Developer', fromSprint: 0 }] });

    const list = await updateTeamMember(ctxFor(owner), m.id, {
      name: '  New Name ',
      githubUsername: '',
      roles: [
        { role: 'Developer', fromSprint: '0' },
        { role: 'Product Owner', fromSprint: '3' },
      ],
    });
    expect(list).toEqual([
      { id: m.id, name: 'New Name', slug: 'member', githubUsername: null, roles: [{ role: 'Developer', fromSprint: 0 }, { role: 'Product Owner', fromSprint: 3 }] },
    ]);
    expect(await AuditLog.findOne({ action: 'TEAM_MEMBER_UPDATED' }).lean()).toMatchObject({ targetType: 'TeamMember', targetId: m.id, summary: 'Team member New Name updated' });

    const ctx = ctxFor(owner);
    await expect(updateTeamMember(ctx, m.id, { name: 'X', roles: [{ role: 'Developer', fromSprint: 0 }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(updateTeamMember(ctx, m.id, { name: 'Valid Name', roles: [] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(updateTeamMember(ctx, m.id, { name: 'Valid Name', roles: [{ role: 'Developer', fromSprint: 11 }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(updateTeamMember(ctx, m.id, { name: 'Valid Name', githubUsername: 'bad name!', roles: [{ role: 'Developer', fromSprint: 0 }] })).rejects.toMatchObject({
      code: 'VALIDATION',
    });
    await expect(updateTeamMember(ctx, MISSING_ID, { name: 'Valid Name', roles: [{ role: 'Developer', fromSprint: 0 }] })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Team member not found.',
    });
    expect((await TeamMember.findById(m.id).lean())!.name).toBe('New Name');
  });
});
