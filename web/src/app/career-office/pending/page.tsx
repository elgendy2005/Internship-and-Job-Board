import type { InternshipView, Page } from '@ijb/shared';
import { Inbox } from 'lucide-react';
import type { Metadata } from 'next';
import { EmptyState, PageHeader, Pagination } from '@/components/app/page';
import { ReviewTable } from '@/features/review/pending-table';
import { load } from '@/lib/api/server';

export const metadata: Metadata = { title: 'Pending review' };

export default async function Pending({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  const page = await load<Page<InternshipView>>('/review/pending', { query: { page: sp.page } });
  return (
    <>
      <PageHeader title="Pending review" description="Postings submitted to your office, oldest first." />
      {page.items.length ? <ReviewTable items={page.items} hrefBase="/career-office/review" /> : <EmptyState icon={Inbox} title="No pending postings" description="You're all caught up." />}
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/career-office/pending" params={{}} />
    </>
  );
}
