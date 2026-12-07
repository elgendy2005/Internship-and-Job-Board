import { AppShell } from '@/components/app/app-shell';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function RecruiterLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireRole(['RECRUITER'], '/recruiter');
  return <AppShell actor={actor}>{children}</AppShell>;
}
