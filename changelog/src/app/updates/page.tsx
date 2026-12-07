import { CHANGELOG_CATEGORIES } from '@ijb/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getJourney } from '@/lib/data';
import { categoryLabel, EntryRow, PageIntro } from '@/lib/listing';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'All updates' };
export const dynamic = 'force-dynamic';

export default async function Updates({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const { entries } = await getJourney();
  const used = CHANGELOG_CATEGORIES.filter((c) => entries.some((e) => e.category === c));
  const list = [...(category ? entries.filter((e) => e.category === category) : entries)].sort((a, b) => b.date.localeCompare(a.date) || b.chapter - a.chapter);
  return (
    <div className="wrap">
      <PageIntro eyebrow="Changelog" title="All updates">
        Every published entry, newest first.
      </PageIntro>
      <nav aria-label="Filter by category" className="flex flex-wrap gap-2 pt-8">
        {[undefined, ...used].map((c) => (
          <Link key={c ?? 'all'} href={c ? `/updates?category=${c}` : '/updates'} className={cn('rounded-full border border-line px-3 py-1 text-sm text-muted hover:text-paper', category === c && 'border-amber text-paper')}>
            {c ? categoryLabel(c) : 'All'}
          </Link>
        ))}
      </nav>
      <ol>{list.map((e) => <EntryRow key={e.id} entry={e} />)}</ol>
    </div>
  );
}
