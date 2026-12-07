import { AppShell } from '@/components/app/app-shell';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireRole(['STUDENT'], '/student');
  return <AppShell actor={actor}>{children}</AppShell>;
}
