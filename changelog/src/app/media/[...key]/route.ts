import { connectDb } from '@ijb/api/database';
import { isPublishedImageKey } from '@ijb/api/domain';
import { getStorage } from '@ijb/api/storage';

const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

/** Serves uploaded screenshots ONLY when they belong to a published entry. Drafts and archived entries return 404. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const path = key.join('/');
  await connectDb();
  if (!(await isPublishedImageKey(path))) return new Response('Not found', { status: 404 });
  const body = await getStorage().get(path).catch(() => null);
  if (!body) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': TYPES[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=300, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
