import { INTERNSHIP_STATUSES, LABELS, type InternshipStatus } from '@ijb/shared';
import { listCompanyInternships } from '@ijb/api/domain';
import { PlusCircle } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader, Pagination } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { RecruiterInternshipsTable } from '@/features/internships/recruiter-table';
import { getServiceContext } from '@/lib/session';
import { cn, withParams } from '@/lib/utils';

export const metadata: Metadata = { title: 'Internships' };

export default async function RecruiterInternships({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = (INTERNSHIP_STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as InternshipStatus) : undefined;
  const page = await listCompanyInternships(await getServiceContext(), { status, page: Number(sp.page) || 1 });
  return (
    <>
      <PageHeader
        title="Internships"
        description="All postings from your company and their approval status."
        actions={
          <Link href="/recruiter/internships/new" className={buttonVariants()}>
            <PlusCircle /> New internship
          </Link>
        }
      />
      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-1.5">
        {[undefined, ...INTERNSHIP_STATUSES].map((s) => (
          <Link
            key={s ?? 'all'}
            href={withParams('/recruiter/internships', {}, { status: s })}
            aria-current={status === s ? 'page' : undefined}
            className={cn('inline-flex h-8 items-center rounded-full border px-3 text-[13px] text-muted-foreground hover:text-foreground', status === s && 'border-foreground/20 bg-card font-medium text-foreground')}
          >
            {s ? LABELS.internshipStatus[s] : 'All'}
          </Link>
        ))}
      </nav>
      <RecruiterInternshipsTable
        rows={page.items.map((i) => ({
          id: i.id,
          title: i.title,
          status: i.status,
          deadlineDate: i.deadlineDate,
          deadlinePassed: i.deadlinePassed,
          isOpen: i.isOpen,
          applicationCount: i.applicationCount,
          createdAt: i.createdAt,
          rejectionReason: i.rejectionReason,
        }))}
      />
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/recruiter/internships" params={{ status }} />
    </>
  );
}
