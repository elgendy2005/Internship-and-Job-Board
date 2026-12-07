import type { Metadata } from 'next';
import { getJourney } from '@/lib/data';
import { EntryRow, PageIntro } from '@/lib/listing';

export const metadata: Metadata = { title: 'Technical decisions' };
export const dynamic = 'force-dynamic';

export default async function Decisions() {
  const { entries } = await getJourney();
  const list = entries.filter((e) => e.technical);
  return (
    <div className="wrap">
      <PageIntro eyebrow="Engineering" title="Technical decisions">
        The reasoning behind the architecture, security model and data design, taken from each chapter&apos;s technical notes.
      </PageIntro>
      <ol>{list.map((e) => <EntryRow key={e.id} entry={e} field="technical" />)}</ol>
    </div>
  );
}
