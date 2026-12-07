import { Controller, Get, Param, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { notFound, type ChangelogEntryView, type JourneyData } from '@ijb/shared';
import type { Request, Response } from 'express';
import { ZipFile } from 'yazl';
import {
  consumeRateLimit,
  fileNameFor,
  getJourneyData,
  getPublishedEntry,
  getPublishedEntryOrThrow,
  isPublishedImageKey,
  listPublishedEntries,
  readImageBytes,
} from '@ijb/api/domain';
import { getStorage } from '@ijb/api/storage';

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const safeName = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 120);
export const keyParam = (raw: unknown) => (Array.isArray(raw) ? raw.join('/') : String(raw ?? ''));
export const mimeFor = (key: string) => MIME[key.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

type Img = ChangelogEntryView['images'][number];

/** Public, read-only data for the Development Journey site. Only published entries are ever exposed. */
@ApiTags('journey')
@Controller('journey')
export class JourneyController {
  @Get()
  @ApiOperation({ summary: 'Published chapters, the team and derived statistics' })
  journey(): Promise<JourneyData> {
    return getJourneyData();
  }

  @Get('entries/:slug')
  @ApiOperation({ summary: 'One published chapter' })
  entry(@Param('slug') slug: string): Promise<ChangelogEntryView> {
    return getPublishedEntryOrThrow(slug);
  }

  @Get('media/*key')
  @ApiOperation({ summary: 'An uploaded screenshot, only while its chapter is published' })
  async media(@Param('key') raw: unknown, @Res() res: Response): Promise<void> {
    const key = keyParam(raw);
    if (!(await isPublishedImageKey(key))) throw notFound();
    const body = await getStorage().get(key).catch(() => null);
    if (!body) throw notFound();
    res.set({ 'Content-Type': mimeFor(key), 'Cache-Control': 'public, max-age=300, must-revalidate', 'X-Content-Type-Options': 'nosniff' });
    res.send(body);
  }

  @Get('download/image/:slug/:imageId')
  @ApiOperation({ summary: 'Download one published screenshot with a meaningful file name' })
  async image(@Param('slug') slug: string, @Param('imageId') imageId: string, @Res() res: Response): Promise<void> {
    const entry = await getPublishedEntry(slug);
    const img = entry?.images.find((i) => i.id === imageId);
    const bytes = img ? await readImageBytes(img) : null;
    if (!img || !bytes) throw notFound();
    res.set({
      'Content-Type': img.mime,
      'Content-Disposition': `attachment; filename="${safeName(fileNameFor(img))}"`,
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(bytes);
  }

  @Get('download/entry/:slug')
  @ApiOperation({ summary: 'ZIP of every screenshot in a chapter, with manifest.json and CAPTIONS.md' })
  async entryZip(@Param('slug') slug: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    await limitDownloads(req);
    const entry = await getPublishedEntry(slug);
    if (!entry || !entry.images.length) throw notFound();
    const prefix = entry.storyIds[0] ? `${entry.storyIds[0]}-` : '';
    await streamZip(res, `${prefix}${entry.slug}-screenshots`, [{ entry, images: entry.images }]);
  }

  @Get('download/pair/:slug/:pairId')
  @ApiOperation({ summary: 'ZIP of one before/after pair' })
  async pairZip(@Param('slug') slug: string, @Param('pairId') pairId: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    await limitDownloads(req);
    const entry = await getPublishedEntry(slug);
    const images = entry?.images.filter((i) => i.pairId === pairId) ?? [];
    if (!entry || images.length < 2) throw notFound();
    await streamZip(res, `${entry.slug}-${safeName(pairId)}-before-after`, [{ entry, images }]);
  }

  @Get('download/all')
  @ApiOperation({ summary: 'ZIP of every published screenshot, one folder per chapter' })
  async allZip(@Req() req: Request, @Res() res: Response): Promise<void> {
    await limitDownloads(req);
    const groups = (await listPublishedEntries()).filter((e) => e.images.length).map((entry) => ({ entry, images: entry.images }));
    if (!groups.length) throw notFound('No published screenshots yet.');
    await streamZip(res, 'internship-job-board-journey-screenshots', groups);
  }
}

async function limitDownloads(req: Request): Promise<void> {
  await consumeRateLimit('zip', req.ip || 'unknown', { limit: 20, windowSeconds: 60 });
}

/** Stream a ZIP of published images with a manifest (captions, story ids, dates, source) and CAPTIONS.md. */
async function streamZip(res: Response, archiveName: string, groups: { entry: ChangelogEntryView; images: Img[] }[]): Promise<void> {
  const zip = new ZipFile();
  const manifest: Record<string, unknown>[] = [];
  const captions: string[] = [`# ${archiveName}`, '', 'Published screenshots from the Internship & Job Board development journey.', ''];

  for (const { entry, images } of groups) {
    const folder = groups.length > 1 ? `${String(entry.chapter).padStart(2, '0')}-${entry.slug}/` : '';
    captions.push(`## ${entry.title} (${entry.date}${entry.storyIds.length ? `, ${entry.storyIds.join(', ')}` : ''})`, '');
    for (const img of images) {
      const bytes = await readImageBytes(img);
      if (!bytes) continue;
      const file = `${folder}${fileNameFor(img)}`;
      zip.addBuffer(bytes, file, { compress: false }); // images are already compressed
      manifest.push({
        file,
        entry: entry.slug,
        title: entry.title,
        date: entry.date,
        storyIds: entry.storyIds,
        type: img.type,
        caption: img.caption,
        width: img.width,
        height: img.height,
        source: img.source ?? 'Internship & Job Board',
      });
      captions.push(`- **${file}** (${img.type}): ${img.caption || img.alt}`);
    }
    captions.push('');
  }
  zip.addBuffer(Buffer.from(JSON.stringify({ generatedAt: new Date().toISOString(), files: manifest }, null, 2)), 'manifest.json');
  zip.addBuffer(Buffer.from(captions.join('\n')), 'CAPTIONS.md');
  zip.end();

  res.set({
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${safeName(archiveName)}.zip"`,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  await new Promise<void>((resolve, reject) => {
    zip.outputStream.on('error', reject).pipe(res).on('finish', resolve).on('error', reject);
  });
}
