import type { ChangelogEntryView } from '@ijb/api/domain';
import { Reveal } from './motion';

type Member = { id: string; name: string; roles: { role: string; fromSprint: number }[]; githubUsername: string | null };

const CEREMONIES = [
  ['Sprint planning', 'Stories are pulled into a Jira sprint with a sprint goal and capacity check.'],
  ['Backlog refinement', 'Acceptance criteria and estimates are reviewed before each sprint.'],
  ['Planning Poker', 'Relative estimation on the Fibonacci scale; the preliminary estimates are documented in estimation.md.'],
  ['Pull requests & code review', 'Every story lands through a PR titled with its Jira key and is reviewed by a teammate (Definition of Done).'],
  ['Testing together', 'Unit tests for the key rule, Gherkin scenarios for behaviour, and an end-to-end journey.'],
  ['Sprint review & retrospective', 'The Product Owner accepts or rejects each story; the retro records one action item for the next sprint.'],
  ['Role rotation', 'The brief requires PO and SM to rotate once, at the start of Sprint 3.'],
];

export function TeamChapter({ team, entries }: { team: Member[]; entries: ChangelogEntryView[] }) {
  const counts = new Map<string, number>();
  for (const e of entries) for (const c of e.contributors) counts.set(c.memberId, (counts.get(c.memberId) ?? 0) + 1);
  return (
    <section id="chapter-team" aria-labelledby="team-title" className="border-t border-line pt-16 pb-24">
      <Reveal>
        <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-amber">Interlude · How we work</div>
        <h2 id="team-title" className="mt-4 max-w-3xl font-display text-4xl leading-[1.05] sm:text-6xl">
          Five people, one backlog.
        </h2>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-muted">
          The roles below come from the team&apos;s own records. Individual contributions are shown only where the Product Owner has verified them against commits,
          pull requests or Jira, so planned work, implemented work and verified work stay distinct.
        </p>
      </Reveal>
      <Reveal className="mt-12">
        <ul className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
          {team.map((m) => (
            <li key={m.id} className="flex flex-col gap-3 bg-ink-2 p-5">
              <span className="flex size-11 items-center justify-center rounded-full border border-line font-display text-lg text-amber">
                {m.name
                  .split(' ')
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join('')}
              </span>
              <div>
                <p className="font-medium">{m.name}</p>
                <ul className="mt-1 text-sm text-muted">
                  {m.roles.map((r) => (
                    <li key={`${r.role}-${r.fromSprint}`}>
                      {r.role} <span className="font-mono text-[11px] text-faint">from S{r.fromSprint}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-auto font-mono text-[11px] text-faint">
                {counts.get(m.id) ? `${counts.get(m.id)} verified contribution${counts.get(m.id) === 1 ? '' : 's'}` : 'No verified contributions recorded yet'}
              </p>
            </li>
          ))}
        </ul>
      </Reveal>
      <div className="mt-14 grid gap-x-12 gap-y-8 md:grid-cols-2">
        {CEREMONIES.map(([title, body], i) => (
          <Reveal key={title} delay={i * 0.04}>
            <h3 className="font-display text-xl">{title}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">{body}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
