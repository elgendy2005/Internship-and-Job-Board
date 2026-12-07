import { AppShell } from '@/components/app/app-shell';
import { requireRole } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function CareerOfficeLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireRole(['CAREER_OFFICE'], '/career-office');
  return <AppShell actor={actor}>{children}</AppShell>;
}
