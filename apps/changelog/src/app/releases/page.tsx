import type { Metadata } from 'next';
import { getJourney } from '@/lib/data';
import { EntryRow, PageIntro } from '@/lib/listing';

export const metadata: Metadata = { title: 'Release history' };
export const dynamic = 'force-dynamic';

export default async function Releases() {
  const { entries } = await getJourney();
  const list = entries.filter((e) => e.category === 'release');
  return (
    <div className="wrap">
      <PageIntro eyebrow="Releases" title="Release history">
        Tagged releases and their notes. A release is listed as completed only when it has actually shipped.
      </PageIntro>
      {list.length ? <ol>{list.map((e) => <EntryRow key={e.id} entry={e} />)}</ol> : <p className="py-12 text-muted">No releases published yet.</p>}
    </div>
  );
}
