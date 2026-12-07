import type { CareerOfficeListItem, Page } from '@ijb/shared';
import { GraduationCap } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/app/badges';
import { EmptyState, PageHeader, Pagination } from '@/components/app/page';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CreateOrgDialog } from '@/features/owner/org-forms';
import { load } from '@/lib/api/server';
import { formatDate } from '@/lib/utils';

export const metadata: Metadata = { title: 'Career offices' };

export default async function CareerOffices({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  const page = await load<Page<CareerOfficeListItem>>('/owner/career-offices', { query: { page: sp.page } });
  return (
    <>
      <PageHeader title="Career offices" description="Offices that review internship postings, and their administrators." actions={<CreateOrgDialog kind="office" />} />
      {page.items.length ? (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
          <Table data-testid="offices-table">
            <TableHeader>
              <TableRow>
                <TableHead>Office</TableHead>
                <TableHead className="hidden md:table-cell">University</TableHead>
                <TableHead>Admins</TableHead>
                <TableHead>Pending</TableHead>
                <TableHead className="hidden lg:table-cell">Created</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link href={`/owner/career-offices/${o.id}`} className="font-medium hover:text-primary">
                      {o.name}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{o.university}</TableCell>
                  <TableCell className="tabular">{o.adminEmailCount}</TableCell>
                  <TableCell className="tabular">{o.pendingCount}</TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(o.createdAt)}</TableCell>
                  <TableCell>{o.status === 'ACTIVE' ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Inactive</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState icon={GraduationCap} title="No career offices yet" description="Create an office and assign its administrators." action={<CreateOrgDialog kind="office" />} />
      )}
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/owner/career-offices" params={{}} />
    </>
  );
}
