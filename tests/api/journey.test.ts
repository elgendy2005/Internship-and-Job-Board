/**
 * HTTP tests of the public Development Journey API (/api/journey/*): published chapters,
 * screenshot media, single downloads and ZIP archives. Drafts and archived chapters must
 * never leak, whichever route is used.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ChangelogEntry, TeamMember } from '@ijb/api/database';
import { LocalDiskAdapter, getStorage, setStorageForTests } from '@ijb/api/storage';
import { createApp } from '../../api/src/app';
import { loadEnv } from '../../api/src/config/env';

let app: INestApplication;
let http: ReturnType<typeof request>;
let publicDir: string;

beforeAll(async () => {
  process.env.AUTH_SECRET = 'journey-test-secret-0123456789-0123456789-abcdef';
  process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
  process.env.WEB_URL = 'http://localhost:3000';
  process.env.AUTH_GOOGLE_ID = '';
  process.env.AUTH_GOOGLE_SECRET = '';
  // Committed ("public" origin) screenshots are read from this directory.
  publicDir = mkdtempSync(path.join(os.tmpdir(), 'ijb-journey-public-'));
  process.env.CHANGELOG_PUBLIC_DIR = publicDir;
  loadEnv();
  setStorageForTests(new LocalDiskAdapter(mkdtempSync(path.join(os.tmpdir(), 'ijb-journey-'))));
  app = await createApp({ logger: false });
  await app.init();
  http = request(app.getHttpServer());
});

afterAll(async () => {
  setStorageForTests(null);
  await app?.close();
});

// ---- helpers ---------------------------------------------------------------------------------

/** Collect the raw response body as a Buffer whatever its content type. */
const binary = (res: NodeJS.ReadableStream, cb: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
};

/** Minimal ZIP reader (central directory + stored/deflated entries), enough to check an archive's content. */
function unzip(buf: Buffer): Map<string, Buffer> {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('not a zip archive');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(data) : Buffer.from(data));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const PNG_A = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);
const PNG_B = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x02]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x03]);

type ImageSpec = { key: string; type?: string; pairId?: string; caption?: string; mime?: string; origin?: 'storage' | 'public'; downloadName?: string; bytes?: Buffer | null };

/** Insert a chapter directly; storage images are written to storage unless bytes is null. */
async function chapter(opts: { slug: string; chapter: number; state?: 'draft' | 'published' | 'archived'; storyIds?: string[]; images?: ImageSpec[]; title?: string }) {
  const images = opts.images ?? [];
  for (const img of images) {
    if (img.bytes === null || img.origin === 'public') continue;
    await getStorage().put(img.key, img.bytes ?? PNG_A, img.mime ?? 'image/png');
  }
  return ChangelogEntry.create({
    slug: opts.slug,
    chapter: opts.chapter,
    title: opts.title ?? `Chapter ${opts.chapter}`,
    date: `2026-10-${String(10 + opts.chapter).padStart(2, '0')}`,
    sprint: 1,
    category: 'feature',
    summary: 'A chapter used by the journey HTTP tests.',
    storyIds: opts.storyIds ?? [],
    workStatus: 'completed',
    publishState: opts.state ?? 'published',
    images: images.map((img, order) => ({
      key: img.key,
      origin: img.origin ?? 'storage',
      type: img.type ?? 'gallery',
      pairId: img.pairId ?? null,
      caption: img.caption ?? '',
      order,
      width: 10,
      height: 10,
      mime: img.mime ?? 'image/png',
      size: 9,
      downloadName: img.downloadName ?? null,
    })),
  });
}

const imageIds = (doc: Awaited<ReturnType<typeof chapter>>) => doc.images.map((i) => String(i._id));

// ---- tests -----------------------------------------------------------------------------------

describe('journey overview and chapters', () => {
  it('returns only published chapters, the team and derived statistics', async () => {
    await TeamMember.create({ name: 'Salma Hany', slug: 'salma', roles: [{ role: 'Product Owner', fromSprint: 0 }] });
    await chapter({ slug: 'kickoff', chapter: 1, images: [{ key: 'changelog/kickoff/a.png' }] });
    await chapter({ slug: 'secret-draft', chapter: 2, state: 'draft' });
    await chapter({ slug: 'old-archived', chapter: 3, state: 'archived' });
    const r = await http.get('/api/journey');
    expect(r.status).toBe(200);
    expect(r.body.entries.map((e: { slug: string }) => e.slug)).toEqual(['kickoff']);
    expect(r.body.team).toEqual([expect.objectContaining({ name: 'Salma Hany', slug: 'salma' })]);
    expect(r.body.stats).toMatchObject({ teamSize: 1, screenshots: 1 });
  });

  it('serves one published chapter and hides drafts, archived and malformed slugs', async () => {
    await chapter({ slug: 'search-filters', chapter: 5, storyIds: ['IJB-8'], images: [{ key: 'changelog/search/a.png', caption: 'Filters' }] });
    await chapter({ slug: 'draft-chapter', chapter: 6, state: 'draft' });
    await chapter({ slug: 'archived-chapter', chapter: 7, state: 'archived' });
    const ok = await http.get('/api/journey/entries/search-filters');
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ slug: 'search-filters', publishState: 'published', storyIds: ['IJB-8'] });
    expect(ok.body.images[0]).toMatchObject({ caption: 'Filters', downloadName: 'IJB-8-search-filters-gallery' });
    for (const slug of ['draft-chapter', 'archived-chapter', 'no-such-chapter', 'UPPER_case']) {
      const r = await http.get(`/api/journey/entries/${slug}`);
      expect(r.status).toBe(404);
      expect(r.body.error.code).toBe('NOT_FOUND');
    }
  });
});

describe('journey media', () => {
  it('serves a published screenshot with public caching and the right type', async () => {
    await chapter({ slug: 'media-ok', chapter: 1, images: [{ key: 'changelog/media-ok/shot.jpg', mime: 'image/jpeg', bytes: JPG }] });
    const r = await http.get('/api/journey/media/changelog/media-ok/shot.jpg').buffer(true).parse(binary);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('image/jpeg');
    expect(r.headers['cache-control']).toBe('public, max-age=300, must-revalidate');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(r.body as Buffer, JPG)).toBe(0);
  });

  it('404s draft images, unknown keys and published images whose file is gone', async () => {
    await chapter({ slug: 'media-draft', chapter: 1, state: 'draft', images: [{ key: 'changelog/media-draft/a.png' }] });
    await chapter({ slug: 'media-lost', chapter: 2, images: [{ key: 'changelog/media-lost/a.png', bytes: null }] });
    // Stored bytes alone are not enough: the key must belong to a published chapter.
    await getStorage().put('changelog/orphan/a.png', PNG_A, 'image/png');
    for (const key of ['changelog/media-draft/a.png', 'changelog/media-lost/a.png', 'changelog/orphan/a.png']) {
      expect((await http.get(`/api/journey/media/${key}`)).status).toBe(404);
    }
  });
});

describe('single screenshot download', () => {
  it('downloads a published image as an attachment with a meaningful name', async () => {
    const doc = await chapter({ slug: 'oauth', chapter: 3, storyIds: ['IJB-5'], images: [{ key: 'changelog/oauth/after.png', type: 'after', bytes: PNG_B }] });
    const [id] = imageIds(doc);
    const r = await http.get(`/api/journey/download/image/oauth/${id}`).buffer(true).parse(binary);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('image/png');
    expect(r.headers['content-disposition']).toBe('attachment; filename="IJB-5-oauth-after.png"');
    expect(Buffer.compare(r.body as Buffer, PNG_B)).toBe(0);
  });

  it('reads committed (public origin) screenshots from the journey public directory', async () => {
    mkdirSync(path.join(publicDir, 'shots'), { recursive: true });
    writeFileSync(path.join(publicDir, 'shots', 'final.png'), PNG_A);
    const doc = await chapter({
      slug: 'committed',
      chapter: 4,
      images: [
        { key: 'shots/final.png', origin: 'public', type: 'final', downloadName: 'release-final' },
        { key: '../../etc/passwd', origin: 'public', type: 'gallery' },
      ],
    });
    const [ok, traversal] = imageIds(doc);
    const r = await http.get(`/api/journey/download/image/committed/${ok}`).buffer(true).parse(binary);
    expect(r.status).toBe(200);
    expect(r.headers['content-disposition']).toBe('attachment; filename="release-final.png"');
    expect(Buffer.compare(r.body as Buffer, PNG_A)).toBe(0);
    // A key escaping the public directory is never read.
    expect((await http.get(`/api/journey/download/image/committed/${traversal}`)).status).toBe(404);
    // Public-origin keys are not served through the storage media route.
    expect((await http.get('/api/journey/media/shots/final.png')).status).toBe(404);
  });

  it('404s unknown images, draft chapters and missing files', async () => {
    const draft = await chapter({ slug: 'dl-draft', chapter: 1, state: 'draft', images: [{ key: 'changelog/dl-draft/a.png' }] });
    const lost = await chapter({ slug: 'dl-lost', chapter: 2, images: [{ key: 'changelog/dl-lost/a.png', bytes: null }] });
    expect((await http.get(`/api/journey/download/image/dl-draft/${imageIds(draft)[0]}`)).status).toBe(404);
    expect((await http.get(`/api/journey/download/image/dl-lost/${imageIds(lost)[0]}`)).status).toBe(404);
    expect((await http.get('/api/journey/download/image/dl-lost/0123456789abcdef01234567')).status).toBe(404);
  });
});

describe('ZIP downloads', () => {
  it('zips every screenshot of a chapter with a manifest and captions', async () => {
    await chapter({
      slug: 'applications',
      chapter: 8,
      storyIds: ['IJB-19', 'IJB-20'],
      title: 'Applying with a CV link',
      images: [
        { key: 'changelog/applications/before.png', type: 'before', caption: 'Old form', bytes: PNG_A },
        { key: 'changelog/applications/after.jpg', type: 'after', caption: 'New form', mime: 'image/jpeg', bytes: JPG },
      ],
    });
    const r = await http.get('/api/journey/download/entry/applications').buffer(true).parse(binary);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/zip');
    expect(r.headers['content-disposition']).toBe('attachment; filename="IJB-19-applications-screenshots.zip"');
    expect(r.headers['cache-control']).toBe('no-store');
    const files = unzip(r.body as Buffer);
    expect([...files.keys()].sort()).toEqual(['CAPTIONS.md', 'IJB-19-applications-after.jpg', 'IJB-19-applications-before.png', 'manifest.json']);
    expect(Buffer.compare(files.get('IJB-19-applications-after.jpg')!, JPG)).toBe(0);
    const manifest = JSON.parse(files.get('manifest.json')!.toString('utf8'));
    expect(manifest.files).toHaveLength(2);
    expect(manifest.files[0]).toMatchObject({ file: 'IJB-19-applications-before.png', entry: 'applications', type: 'before', caption: 'Old form', storyIds: ['IJB-19', 'IJB-20'], source: 'Internship & Job Board' });
    const captions = files.get('CAPTIONS.md')!.toString('utf8');
    expect(captions).toContain('## Applying with a CV link (2026-10-18, IJB-19, IJB-20)');
    expect(captions).toContain('- **IJB-19-applications-after.jpg** (after): New form');
  });

  it('404s a chapter ZIP for drafts and chapters without screenshots', async () => {
    await chapter({ slug: 'zip-draft', chapter: 1, state: 'draft', images: [{ key: 'changelog/zip-draft/a.png' }] });
    await chapter({ slug: 'zip-empty', chapter: 2 });
    expect((await http.get('/api/journey/download/entry/zip-draft')).status).toBe(404);
    expect((await http.get('/api/journey/download/entry/zip-empty')).status).toBe(404);
  });

  it('zips one before/after pair and refuses incomplete pairs', async () => {
    await chapter({
      slug: 'dashboard',
      chapter: 9,
      images: [
        { key: 'changelog/dashboard/b.png', type: 'before', pairId: 'kpis', bytes: PNG_A },
        { key: 'changelog/dashboard/a.png', type: 'after', pairId: 'kpis', bytes: PNG_B },
        { key: 'changelog/dashboard/solo.png', type: 'before', pairId: 'lonely' },
        { key: 'changelog/dashboard/other.png', type: 'gallery' },
      ],
    });
    const r = await http.get('/api/journey/download/pair/dashboard/kpis').buffer(true).parse(binary);
    expect(r.status).toBe(200);
    expect(r.headers['content-disposition']).toBe('attachment; filename="dashboard-kpis-before-after.zip"');
    const files = unzip(r.body as Buffer);
    expect([...files.keys()].sort()).toEqual(['CAPTIONS.md', 'dashboard-after.png', 'dashboard-before.png', 'manifest.json']);
    expect((await http.get('/api/journey/download/pair/dashboard/lonely')).status).toBe(404);
    expect((await http.get('/api/journey/download/pair/no-such-chapter/kpis')).status).toBe(404);
  });

  it('404s the full archive when nothing is published', async () => {
    await chapter({ slug: 'only-draft', chapter: 1, state: 'draft', images: [{ key: 'changelog/only-draft/a.png' }] });
    const r = await http.get('/api/journey/download/all');
    expect(r.status).toBe(404);
    expect(r.body.error.message).toBe('No published screenshots yet.');
  });

  it('zips every published chapter into its own folder, skipping drafts and missing files', async () => {
    await chapter({ slug: 'first', chapter: 1, images: [{ key: 'changelog/first/a.png', bytes: PNG_A }] });
    await chapter({ slug: 'second', chapter: 12, images: [{ key: 'changelog/second/a.png', bytes: PNG_B }, { key: 'changelog/second/gone.png', bytes: null }] });
    await chapter({ slug: 'hidden', chapter: 3, state: 'draft', images: [{ key: 'changelog/hidden/a.png' }] });
    await chapter({ slug: 'no-images', chapter: 4 });
    const r = await http.get('/api/journey/download/all').buffer(true).parse(binary);
    expect(r.status).toBe(200);
    expect(r.headers['content-disposition']).toBe('attachment; filename="internship-job-board-journey-screenshots.zip"');
    const files = unzip(r.body as Buffer);
    expect([...files.keys()].sort()).toEqual(['01-first/first-gallery.png', '12-second/second-gallery.png', 'CAPTIONS.md', 'manifest.json']);
    expect(Buffer.compare(files.get('12-second/second-gallery.png')!, PNG_B)).toBe(0);
    expect(JSON.parse(files.get('manifest.json')!.toString('utf8')).files).toHaveLength(2);
    expect(files.get('CAPTIONS.md')!.toString('utf8')).not.toContain('hidden');
  });

  it('rate limits ZIP downloads per client', async () => {
    await chapter({ slug: 'popular', chapter: 1, images: [{ key: 'changelog/popular/a.png' }] });
    // The limiter uses fixed 60 s windows: do not start right before a window boundary.
    const intoWindow = Date.now() % 60_000;
    if (intoWindow > 50_000) await new Promise((resolve) => setTimeout(resolve, 60_000 - intoWindow + 100));
    for (let i = 0; i < 20; i++) {
      expect((await http.get('/api/journey/download/entry/popular').buffer(true).parse(binary)).status).toBe(200);
    }
    const limited = await http.get('/api/journey/download/entry/popular');
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
  });
});
