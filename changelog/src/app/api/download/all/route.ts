import { listPublishedEntries } from '@ijb/api/domain';
import { limitDownloads, zipResponse } from '@/lib/downloads';

export async function GET(req: Request) {
  const limited = await limitDownloads(req);
  if (limited) return limited;
  const entries = await listPublishedEntries();
  const groups = entries.filter((e) => e.images.length).map((entry) => ({ entry, images: entry.images }));
  if (!groups.length) return new Response('No published screenshots yet.', { status: 404 });
  return zipResponse('internship-job-board-journey-screenshots', groups);
}
