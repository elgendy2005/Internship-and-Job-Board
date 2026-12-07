import { APPLICATION_STATUSES, LABELS, type ApplicationStatus, type ApplicationView, type InternshipView, type Page } from '@ijb/shared';
import { Download, ExternalLink, UsersRound } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge, StatusBadge } from '@/components/app/badges';
import { EmptyState, PageHeader, Pagination } from '@/components/app/page';
import { Button, buttonVariants } from '@/components/ui/button';
import { Label, NativeSelect } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { load } from '@/lib/api/server';
import { formatDate, withParams } from '@/lib/utils';

export const metadata: Metadata = { title: 'Applicants' };

export default async function Applicants({ searchParams }: { searchParams: Promise<{ internship?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = (APPLICATION_STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as ApplicationStatus) : undefined;
  const internshipId = sp.internship && /^[a-f0-9]{24}$/i.test(sp.internship) ? sp.internship : undefined;
  const [apps, internships] = await Promise.all([
    load<Page<ApplicationView>>('/recruiter/applications', { query: { internshipId, status, page: sp.page } }),
    load<Page<InternshipView>>('/recruiter/internships'),
  ]);
  return (
    <>
      <PageHeader
        title="Applicants"
        description="Applications to your company's internships. Only your company can see them."
        actions={
          <a
            href={withParams('/api/recruiter/applications', {}, { format: 'csv', internshipId, status })}
            className={buttonVariants({ variant: 'outline' })}
            data-testid="export-csv"
          >
            <Download /> Export CSV
          </a>
        }
      />
      <form method="get" className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4 shadow-soft">
        <div className="flex min-w-56 flex-col gap-1.5">
          <Label htmlFor="internship">Internship</Label>
          <NativeSelect id="internship" name="internship" defaultValue={internshipId ?? ''}>
            <option value="">All internships</option>
            {internships.items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex min-w-40 flex-col gap-1.5">
          <Label htmlFor="status">Status</Label>
          <NativeSelect id="status" name="status" defaultValue={status ?? ''}>
            <option value="">Any status</option>
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LABELS.applicationStatus[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>
      {apps.items.length ? (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
          <Table data-testid="applicants-table">
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead className="hidden md:table-cell">Internship</TableHead>
                <TableHead className="hidden sm:table-cell">Applied</TableHead>
                <TableHead>CV</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {apps.items.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <Link href={`/recruiter/applicants/${a.id}`} className="font-medium hover:text-primary">
                      {a.student?.name}
                    </Link>
                    {a.student?.university ? (
                      <div className="mt-0.5">
                        <Badge tone="accent" className="h-5 text-[11px]">
                          {a.student.university}
                        </Badge>
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{a.internship.title}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell tabular">{formatDate(a.appliedAt)}</TableCell>
                  <TableCell>
                    <a href={a.cvUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-primary hover:underline">
                      Open <ExternalLink className="size-3.5" />
                    </a>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={a.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState icon={UsersRound} title="No applicants match" description="Applicants appear here after students apply to your approved postings." />
      )}
      <Pagination page={apps.page} pageCount={apps.pageCount} total={apps.total} path="/recruiter/applicants" params={{ internship: internshipId, status }} />
    </>
  );
}
