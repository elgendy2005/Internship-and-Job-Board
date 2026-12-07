import type { InternshipView, Page } from '@ijb/shared';
import { Inbox } from 'lucide-react';
import type { Metadata } from 'next';
import { EmptyState, PageHeader, Pagination } from '@/components/app/page';
import { ReviewTable } from '@/features/review/pending-table';
import { load } from '@/lib/api/server';

export const metadata: Metadata = { title: 'Review queue' };

export default async function OwnerReviewQueue({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  const page = await load<Page<InternshipView>>('/review/pending', { query: { page: sp.page } });
  return (
    <>
      <PageHeader title="Review queue" description="Pending postings across every career office, oldest first. Owners may approve or reject any of them." />
      {page.items.length ? <ReviewTable items={page.items} hrefBase="/owner/review" /> : <EmptyState icon={Inbox} title="Nothing to review" />}
      <Pagination page={page.page} pageCount={page.pageCount} total={page.total} path="/owner/review" params={{}} />
    </>
  );
}
