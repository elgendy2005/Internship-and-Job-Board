import type { InternshipView, InternshipViewerState, Page } from '@ijb/shared';
import { Bookmark } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, PageHeader, Pagination } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { InternshipCard } from '@/features/internships/internship-card';
import { api, load } from '@/lib/api/server';

export const metadata: Metadata = { title: 'Saved internships' };

export default async function SavedPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  const saved = await load<Page<InternshipView>>('/me/saved', { query: { page: sp.page } });
  const states = saved.items.length
    ? await api<Record<string, InternshipViewerState>>('/me/internship-states', { query: { ids: saved.items.map((i) => i.id).join(',') } }).catch(() => ({}) as Record<string, InternshipViewerState>)
    : {};
  return (
    <>
      <PageHeader
        eyebrow="Student"
        title="Saved internships"
        description="Postings you bookmarked. Only you can see this list. Postings that are withdrawn or no longer approved disappear from it."
      />
      {saved.items.length ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="saved-list">
            {saved.items.map((i) => (
              <InternshipCard key={i.id} internship={i} saved appliedStatus={states[i.id]?.application?.status ?? null} />
            ))}
          </div>
          <Pagination page={saved.page} pageCount={saved.pageCount} total={saved.total} path="/student/saved" params={{}} />
        </>
      ) : (
        <EmptyState
          icon={Bookmark}
          title="Nothing saved yet"
          description="Tap the bookmark on any internship to keep it here for later."
          action={
            <Link href="/internships" className={buttonVariants({ variant: 'brand' })}>
              Browse internships
            </Link>
          }
        />
      )}
    </>
  );
}
