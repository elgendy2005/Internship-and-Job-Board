import { APPLICATION_STATUSES, LABELS, type ApplicationStatus, type ApplicationView, type NamedOption, type Page } from '@ijb/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { PageHeader, Pagination } from '@/components/app/page';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { load } from '@/lib/api/server';
import { formatDate } from '@/lib/utils';

export const metadata: Metadata = { title: 'Applications' };

export default async function OwnerApplications({ searchParams }: { searchParams: Promise<{ company?: string; internship?: string; student?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = (APPLICATION_STATUSES as readonly string[]).includes(sp.status ?? '') ? (sp.status as ApplicationStatus) : undefined;
  const student = sp.student?.slice(0, 80) || undefined;
  const [page, companies] = await Promise.all([
    load<Page<ApplicationView>>('/owner/applications', { query: { companyId: sp.company, internshipId: sp.internship, student, status, page: sp.page } }),
    load<NamedOption[]>('/owner/companies/options'),
  ]);
  return (
    <>
      <PageHeader title="Applications" description="All applications on the platform with their status history." />
      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_170px_auto] sm:items-end">
        {sp.internship ? <input type="hidden" name="internship" value={sp.internship} /> : null}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="student">Student</Label>
          <Input id="student" name="student" defaultValue={student} placeholder="Name or email" />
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
          <Label htmlFor="status">Status</Label>
          <NativeSelect id="status" name="status" defaultValue={status ?? ''}>
            <option value="">Any</option>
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
      {sp.internship ? (
        <p className="mb-3 text-sm text-muted-foreground">
          Filtered to one internship ·{' '}
          <Link href="/owner/applications" className="text-primary hover:underline">
            clear
          </Link>
        </p>
      ) : null}
      <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Internship</TableHead>
              <TableHead className="hidden md:table-cell">Company</TableHead>
              <TableHead className="hidden sm:table-cell">Applied</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.items.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <Link href={`/owner/applications/${a.id}`} className="font-medium hover:text-primary">
                    {a.student?.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">{a.student?.email}</p>
                </TableCell>
                <TableCell>{a.internship.title}</TableCell>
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
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/owner/applications" params={{ company: sp.company, internship: sp.internship, student, status }} />
    </>
  );
}
