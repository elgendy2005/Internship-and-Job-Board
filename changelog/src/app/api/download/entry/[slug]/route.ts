import { getPublishedEntry } from '@ijb/api/domain';
import { limitDownloads, zipResponse } from '@/lib/downloads';

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const limited = await limitDownloads(req);
  if (limited) return limited;
  const { slug } = await params;
  const entry = await getPublishedEntry(slug);
  if (!entry || !entry.images.length) return new Response('Not found', { status: 404 });
  const prefix = entry.storyIds[0] ? `${entry.storyIds[0]}-` : '';
  return zipResponse(`${prefix}${entry.slug}-screenshots`, [{ entry, images: entry.images }]);
}
