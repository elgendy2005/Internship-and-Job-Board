import { getPublishedEntry } from '@ijb/api/domain';
import { limitDownloads, zipResponse } from '@/lib/downloads';

export async function GET(req: Request, { params }: { params: Promise<{ slug: string; pairId: string }> }) {
  const limited = await limitDownloads(req);
  if (limited) return limited;
  const { slug, pairId } = await params;
  const entry = await getPublishedEntry(slug);
  const images = entry?.images.filter((i) => i.pairId === pairId) ?? [];
  if (!entry || images.length < 2) return new Response('Not found', { status: 404 });
  return zipResponse(`${entry.slug}-${pairId}-before-after`, [{ entry, images }]);
}
