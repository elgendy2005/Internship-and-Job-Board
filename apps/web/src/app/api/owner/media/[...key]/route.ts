import { getStorage } from '@ijb/storage';
import { getActor } from '@/lib/session';

const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

/** Owner-only preview of uploaded (possibly unpublished) screenshots. Public serving lives on the changelog site. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const actor = await getActor();
  if (!actor || actor.role !== 'OWNER') return new Response('Not found', { status: 404 });
  const { key } = await params;
  const path = key.join('/');
  let body: Buffer | null = null;
  try {
    body = await getStorage().get(path);
  } catch {
    return new Response('Not found', { status: 404 });
  }
  if (!body) return new Response('Not found', { status: 404 });
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  return new Response(new Uint8Array(body), {
    headers: { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' },
  });
}
