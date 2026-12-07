import type { InternshipView, Page } from '@ijb/shared';
import { History } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, PageHeader, Pagination } from '@/components/app/page';
import { ReviewTable } from '@/features/review/pending-table';
import { load } from '@/lib/api/server';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Review history' };

export default async function ReviewHistoryPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const sp = await searchParams;
  const status = sp.status === 'APPROVED' || sp.status === 'REJECTED' ? sp.status : undefined;
  const page = await load<Page<InternshipView>>('/review/history', { query: { status, page: sp.page } });
  return (
    <>
      <PageHeader title="Review history" description="Postings your office has already decided, most recent first." />
      <nav aria-label="Filter by decision" className="mb-4 flex gap-1.5">
        {[undefined, 'APPROVED', 'REJECTED'].map((s) => (
          <Link
            key={s ?? 'all'}
            href={s ? `/career-office/history?status=${s}` : '/career-office/history'}
            className={cn('inline-flex h-8 items-center rounded-full border px-3.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground', status === s && 'border-primary/30 bg-accent font-medium text-accent-foreground')}
          >
            {s === 'APPROVED' ? 'Approved' : s === 'REJECTED' ? 'Rejected' : 'All'}
          </Link>
        ))}
      </nav>
      {page.items.length ? <ReviewTable items={page.items} hrefBase="/career-office/review" showDecision /> : <EmptyState icon={History} title="No decisions yet" />}
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/career-office/history" params={{ status }} />
    </>
  );
}
