import { APPLICATION_STATUSES, LABELS, type ApplicationStatus } from '@ijb/shared';
import { listMyApplications } from '@ijb/api/domain';
import { FileText } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { EmptyState, PageHeader, Pagination } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getServiceContext } from '@/lib/session';
import { cn, formatDate, withParams } from '@/lib/utils';

export const metadata: Metadata = { title: 'My applications' };

export default async function MyApplications({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = (APPLICATION_STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as ApplicationStatus) : undefined;
  const ctx = await getServiceContext();
  const apps = await listMyApplications(ctx, { status, page: Number(sp.page) || 1 });
  const total = Object.values(apps.counts).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader title="My applications" description="Every application you have submitted and where it stands right now." />
      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-1.5">
        {[undefined, ...APPLICATION_STATUSES].map((s) => (
          <Link
            key={s ?? 'all'}
            href={withParams('/student/applications', {}, { status: s })}
            aria-current={status === s ? 'page' : undefined}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] text-muted-foreground hover:text-foreground',
              status === s && 'border-foreground/20 bg-card font-medium text-foreground',
            )}
          >
            {s ? LABELS.applicationStatus[s] : 'All'}
            <span className="tabular text-xs">{s ? apps.counts[s] : total}</span>
          </Link>
        ))}
      </nav>
      {apps.items.length ? (
        <div className="rounded-xl border bg-card">
          <Table data-testid="my-applications">
            <TableHeader>
              <TableRow>
                <TableHead>Internship</TableHead>
                <TableHead className="hidden md:table-cell">Company</TableHead>
                <TableHead className="hidden sm:table-cell">Applied</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {apps.items.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <Link href={`/student/applications/${a.id}`} className="font-medium hover:text-primary">
                      {a.internship.title}
                    </Link>
                    <div className="text-xs text-muted-foreground md:hidden">{a.company.name}</div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{a.company.name}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell tabular">{formatDate(a.appliedAt)}</TableCell>
                  <TableCell>
                    <StatusBadge status={a.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState
          icon={FileText}
          title={status ? `No ${LABELS.applicationStatus[status].toLowerCase()} applications` : 'You have not applied yet'}
          description="Browse approved internships and apply with a link to your CV."
          action={
            <Link href="/internships" className={buttonVariants()}>
              Browse internships
            </Link>
          }
        />
      )}
      <Pagination page={apps.page} pageCount={apps.pageCount} total={apps.total} path="/student/applications" params={{ status }} />
    </>
  );
}
