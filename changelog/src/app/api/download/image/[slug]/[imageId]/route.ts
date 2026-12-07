import { connectDb } from '@ijb/api/database';
import { fileNameFor, getPublishedEntry, readImageBytes } from '@ijb/api/domain';
import { attachment } from '@/lib/downloads';

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; imageId: string }> }) {
  const { slug, imageId } = await params;
  await connectDb();
  const entry = await getPublishedEntry(slug);
  const img = entry?.images.find((i) => i.id === imageId);
  if (!img) return new Response('Not found', { status: 404 });
  const bytes = await readImageBytes(img);
  if (!bytes) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': img.mime, 'Content-Disposition': attachment(fileNameFor(img)), 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' },
  });
}
