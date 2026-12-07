import type { Metadata } from 'next';
import { TeamChapter } from '@/components/team';
import { getJourney } from '@/lib/data';
import { PageIntro } from '@/lib/listing';

export const metadata: Metadata = { title: 'Team contributions' };
export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const { team, entries } = await getJourney();
  const verified = entries.flatMap((e) => e.contributors.map((c) => ({ ...c, entry: e })));
  return (
    <div className="wrap">
      <PageIntro eyebrow="Team" title="Team contributions">
        Roles, ceremonies and verified contributions.
      </PageIntro>
      <TeamChapter team={team} entries={entries} />
      <section className="border-t border-line pt-12">
        <h2 className="font-display text-3xl">Verified contributions</h2>
        {verified.length ? (
          <ul className="mt-6 divide-y divide-line">
            {verified.map((v) => (
              <li key={`${v.entry.id}-${v.memberId}`} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>
                  <span className="text-paper">{v.name}</span> <span className="text-muted">· {v.contribution || 'contributed'}</span>
                </span>
                <span className="text-faint">{v.entry.title}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 max-w-2xl text-muted">
            No contributions have been verified yet. The Product Owner records them from evidence (commits, pull requests, Jira) in the platform&apos;s changelog CMS.
          </p>
        )}
      </section>
    </div>
  );
}
