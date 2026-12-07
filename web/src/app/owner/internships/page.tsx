import { INTERNSHIP_STATUSES, LABELS, type InternshipStatus, type InternshipView, type NamedOption, type Page } from '@ijb/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { PageHeader, Pagination } from '@/components/app/page';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { load } from '@/lib/api/server';
import { formatCalendarDate, formatDate } from '@/lib/utils';

export const metadata: Metadata = { title: 'All internships' };

export default async function OwnerInternships({ searchParams }: { searchParams: Promise<{ status?: string; company?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = (INTERNSHIP_STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as InternshipStatus) : undefined;
  const q = sp.q?.slice(0, 80) || undefined;
  const [page, companies] = await Promise.all([
    load<Page<InternshipView>>('/owner/internships', { query: { status, companyId: sp.company, q, page: sp.page } }),
    load<NamedOption[]>('/owner/companies/options'),
  ]);
  return (
    <>
      <PageHeader title="Internships" description="Every posting on the platform, in every approval state." />
      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_180px_auto] sm:items-end">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="q">Title</Label>
          <Input id="q" name="q" defaultValue={q} placeholder="Search titles" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="company">Company</Label>
          <NativeSelect id="company" name="company" defaultValue={sp.company ?? ''}>
            <option value="">All companies</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="status">Approval status</Label>
          <NativeSelect id="status" name="status" defaultValue={status ?? ''}>
            <option value="">Any</option>
            {INTERNSHIP_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LABELS.internshipStatus[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>
      <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Posting</TableHead>
              <TableHead className="hidden md:table-cell">Company</TableHead>
              <TableHead className="hidden lg:table-cell">Office</TableHead>
              <TableHead className="hidden sm:table-cell">Deadline</TableHead>
              <TableHead>Applicants</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.items.map((i) => (
              <TableRow key={i.id}>
                <TableCell>
                  <Link href={`/owner/internships/${i.id}`} className="font-medium hover:text-primary">
                    {i.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">created {formatDate(i.createdAt)}</p>
                </TableCell>
                <TableCell className="hidden md:table-cell">{i.company.name}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{i.careerOffice?.name ?? '—'}</TableCell>
                <TableCell className="hidden sm:table-cell tabular">{formatCalendarDate(i.deadlineDate)}</TableCell>
                <TableCell className="tabular">
                  <Link href={`/owner/applications?internship=${i.id}`} className="hover:text-primary">
                    {i.applicationCount}
                  </Link>
                </TableCell>
                <TableCell>
                  <StatusBadge status={i.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/owner/internships" params={{ status, company: sp.company, q }} />
    </>
  );
}
