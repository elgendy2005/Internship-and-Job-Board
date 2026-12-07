import { AppShell } from '@/components/app/app-shell';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireRole(['OWNER'], '/owner');
  return <AppShell actor={actor}>{children}</AppShell>;
}
