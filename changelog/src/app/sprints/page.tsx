import { STORIES } from '@ijb/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { StatusPill, StoryChip } from '@/components/site';
import { getJourney } from '@/lib/data';
import { PageIntro } from '@/lib/listing';
import { formatCalendarDate } from '@/lib/utils';

export const metadata: Metadata = { title: 'Sprint timeline' };
export const dynamic = 'force-dynamic';

const GOALS: Record<number, string> = {
  0: 'Setup: vision, backlog of 15 stories with points, Definition of Done, repository and Jira.',
  1: 'Authentication, internship creation and Career Office approval.',
  2: 'Student browsing and applications with the business rules.',
  3: 'Application tracking and recruitment status management; user feedback; PO/SM rotation.',
  4: 'Search and filters, improvements from feedback, release v1.0.',
};

export default async function Sprints() {
  const { entries } = await getJourney();
  const sprints = [0, 1, 2, 3, 4];
  return (
    <div className="wrap">
      <PageIntro eyebrow="Sprint timeline" title="Five sprints">
        Sprint goals and story allocation come from the team&apos;s forecast (forecast.md). Entries are grouped by their planned sprint; their dates show when the work
        actually landed.
      </PageIntro>
      <ol className="relative mt-12 border-s border-line">
        {sprints.map((s) => {
          const list = entries.filter((e) => e.sprint === s);
          const stories = STORIES.filter((st) => (s === 0 ? false : st.plannedSprint === s));
          return (
            <li key={s} className="relative ps-8 pb-16">
              <span className="absolute -start-[7px] top-2 size-3.5 rounded-full border-2 border-amber bg-ink" />
              <div className="font-mono text-xs text-amber">Sprint {s}</div>
              <h2 className="mt-2 font-display text-3xl">{GOALS[s]}</h2>
              {stories.length ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-faint">{stories.reduce((a, x) => a + x.points, 0)} SP planned</span>
                  {stories.map((st) => (
                    <StoryChip key={st.id} id={st.id} title={st.title} />
                  ))}
                </div>
              ) : null}
              <ul className="mt-6 grid gap-3 md:grid-cols-2">
                {list.map((e) => (
                  <li key={e.id}>
                    <Link href={`/features/${e.slug}`} className="flex h-full flex-col gap-2 rounded-xl border border-line p-4 hover:border-amber">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-faint">{formatCalendarDate(e.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                        <StatusPill status={e.workStatus} />
                      </div>
                      <span className="font-display text-xl">{e.title}</span>
                    </Link>
                  </li>
                ))}
                {!list.length ? <li className="text-sm text-faint">No published entries for this sprint yet.</li> : null}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
