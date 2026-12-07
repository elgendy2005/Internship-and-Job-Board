import type { CompanyListItem, Page } from '@ijb/shared';
import { Building2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/app/badges';
import { EmptyState, PageHeader, Pagination } from '@/components/app/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CompanyMark } from '@/features/internships/internship-card';
import { CreateOrgDialog } from '@/features/owner/org-forms';
import { load } from '@/lib/api/server';

export const metadata: Metadata = { title: 'Companies' };

export default async function Companies({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = sp.q?.slice(0, 80) || undefined;
  const page = await load<Page<CompanyListItem>>('/owner/companies', { query: { q, page: sp.page } });
  return (
    <>
      <PageHeader title="Companies" description="Registered companies and the recruiter emails authorized to post for them." actions={<CreateOrgDialog kind="company" />} />
      <form method="get" className="mb-4 flex max-w-md gap-2">
        <Input name="q" defaultValue={q} placeholder="Search companies" aria-label="Search companies" />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      {page.items.length ? (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
          <Table data-testid="companies-table">
            <TableHeader>
              <TableRow>
                <TableHead>Company</TableHead>
                <TableHead className="hidden md:table-cell">Industry</TableHead>
                <TableHead>Authorized emails</TableHead>
                <TableHead className="hidden sm:table-cell">Recruiters</TableHead>
                <TableHead className="hidden sm:table-cell">Postings</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/owner/companies/${c.id}`} className="flex items-center gap-3 font-medium hover:text-primary">
                      <CompanyMark name={c.name} logoUrl={c.logoUrl} className="size-8 text-xs" /> {c.name}
                    </Link>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{c.industry}</TableCell>
                  <TableCell className="tabular">{c.authorizedEmailCount}</TableCell>
                  <TableCell className="hidden sm:table-cell tabular">{c.recruiterCount}</TableCell>
                  <TableCell className="hidden sm:table-cell tabular">{c.internshipCount}</TableCell>
                  <TableCell>{c.status === 'ACTIVE' ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Suspended</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState icon={Building2} title="No companies yet" description="Register a company, then authorize its recruiters' email addresses." action={<CreateOrgDialog kind="company" />} />
      )}
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/owner/companies" params={{ q }} />
    </>
  );
}
