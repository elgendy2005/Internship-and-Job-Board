import 'server-only';
import { Readable } from 'node:stream';
import { connectDb } from '@ijb/api/database';
import { consumeRateLimit, fileNameFor, readImageBytes, type ChangelogEntryView } from '@ijb/api/domain';
import { ZipFile } from 'yazl';

const safeName = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 120);

export function attachment(filename: string) {
  return `attachment; filename="${safeName(filename)}"`;
}

export async function limitDownloads(req: Request): Promise<Response | null> {
  await connectDb();
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0]!.trim() || 'local';
  try {
    await consumeRateLimit('zip', ip, { limit: 20, windowSeconds: 60 });
    return null;
  } catch {
    return new Response('Too many downloads. Please wait a minute.', { status: 429 });
  }
}

type Img = ChangelogEntryView['images'][number];

/**
 * Stream a ZIP of published images with a manifest (captions, story ids, dates, source)
 * and a human-readable CAPTIONS.md.
 */
export async function zipResponse(archiveName: string, groups: { entry: ChangelogEntryView; images: Img[] }[]): Promise<Response> {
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
      manifest.push({ file, entry: entry.slug, title: entry.title, date: entry.date, storyIds: entry.storyIds, type: img.type, caption: img.caption, width: img.width, height: img.height, source: img.source ?? 'Internship & Job Board' });
      captions.push(`- **${file}** (${img.type}): ${img.caption || img.alt}`);
    }
    captions.push('');
  }
  zip.addBuffer(Buffer.from(JSON.stringify({ generatedAt: new Date().toISOString(), files: manifest }, null, 2)), 'manifest.json');
  zip.addBuffer(Buffer.from(captions.join('\n')), 'CAPTIONS.md');
  zip.end();

  return new Response(Readable.toWeb(zip.outputStream as Readable) as ReadableStream, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': attachment(`${archiveName}.zip`),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
