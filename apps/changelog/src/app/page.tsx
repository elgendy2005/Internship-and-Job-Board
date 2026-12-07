import { ArrowDown } from 'lucide-react';
import { ChapterRail } from '@/components/chapter-rail';
import { Chapter } from '@/components/chapter';
import { GitHubFeed } from '@/components/github-feed';
import { CountUp, Parallax, Reveal } from '@/components/motion';
import { LogoMark } from '@/components/site';
import { TeamChapter } from '@/components/team';
import { getJourney } from '@/lib/data';
import { formatCalendarDate } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function JourneyPage() {
  const { entries, team, stats } = await getJourney();
  const chapters = entries.filter((e) => e.category !== 'release' || e.workStatus !== 'planned');
  const teamIndex = chapters.findIndex((e) => e.sprint >= 2);
  const before = teamIndex === -1 ? chapters : chapters.slice(0, teamIndex);
  const after = teamIndex === -1 ? [] : chapters.slice(teamIndex);
  const rail = chapters.map((e) => ({ id: `chapter-${e.slug}`, chapter: e.chapter, title: e.title, sprint: e.sprint, date: e.date, status: e.workStatus }));

  const figures = [
    { label: 'Team members', value: stats.teamSize },
    { label: 'Days documented', value: stats.days },
    { label: 'Milestones completed', value: stats.milestones, of: stats.totalMilestones },
    { label: 'User stories delivered', value: stats.storiesCompleted, of: stats.totalStories },
    { label: 'Releases', value: stats.releases },
  ];

  return (
    <>
      <section className="relative overflow-hidden border-b border-line" aria-labelledby="hero-title">
        <div className="grain pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_30%_0%,black,transparent_70%)]" />
        <div className="wrap relative pt-20 pb-24 sm:pt-28">
          <Reveal>
            <div className="flex items-center gap-3">
              <LogoMark className="size-9" />
              <span className="font-mono text-[11px] uppercase tracking-[0.25em] text-faint">SET 312 · Group 2 · Development journey</span>
            </div>
            <h1 id="hero-title" className="mt-10 max-w-5xl font-display text-5xl leading-[0.98] text-balance sm:text-7xl lg:text-[88px]">
              From an Idea to a Complete <em className="text-amber not-italic">Internship Platform.</em>
            </h1>
            <p className="mt-8 max-w-2xl text-lg leading-relaxed text-muted text-pretty sm:text-xl">
              An engineering journey documenting every decision, feature, iteration, and improvement behind our Internship &amp; Job Board.
            </p>
          </Reveal>

          <Reveal delay={0.1} className="mt-14">
            <ul className="flex flex-wrap gap-x-6 gap-y-3">
              {team.map((m) => (
                <li key={m.id} className="text-sm">
                  <span className="text-paper">{m.name}</span> <span className="text-faint">· {m.roles[0]?.role}</span>
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal delay={0.15} className="mt-14">
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3 lg:grid-cols-5" data-testid="hero-stats">
              {figures.map((f) => (
                <div key={f.label} className="bg-ink-2 p-5">
                  <dt className="text-xs text-faint">{f.label}</dt>
                  <dd className="mt-2 font-display text-4xl">
                    <CountUp value={f.value} />
                    {f.of !== undefined ? <span className="text-lg text-faint"> / {f.of}</span> : null}
                  </dd>
                </div>
              ))}
            </dl>
            {stats.firstDate && stats.lastDate ? (
              <p className="mt-4 font-mono text-[11px] text-faint">
                {formatCalendarDate(stats.firstDate)} → {formatCalendarDate(stats.lastDate)} · {stats.screenshots} screenshots · figures computed from published entries
              </p>
            ) : null}
          </Reveal>

          <a href={rail[0] ? `#${rail[0].id}` : '#main'} className="group mt-16 inline-flex items-center gap-3 text-sm text-muted hover:text-paper">
            <span className="flex size-10 items-center justify-center rounded-full border border-line transition-colors group-hover:border-amber">
              <ArrowDown className="size-4 animate-bounce group-hover:text-amber motion-reduce:animate-none" />
            </span>
            Explore the journey
          </a>
        </div>
        <Parallax className="pointer-events-none absolute -end-24 top-24 hidden select-none font-display text-[360px] leading-none text-paper/[0.03] xl:block" distance={80}>
          <span aria-hidden>{String(entries.length).padStart(2, '0')}</span>
        </Parallax>
      </section>

      {chapters.length ? (
        <div className="wrap grid gap-10 pt-6 lg:grid-cols-[230px_1fr] lg:gap-16">
          <aside className="contents lg:block lg:pt-16">
            <ChapterRail items={rail} />
          </aside>
          <div className="min-w-0">
            {before.map((e) => (
              <Chapter key={e.id} entry={e} />
            ))}
            {team.length ? <TeamChapter team={team} entries={entries} /> : null}
            {after.map((e) => (
              <Chapter key={e.id} entry={e} />
            ))}
            <GitHubFeed />
          </div>
        </div>
      ) : (
        <div className="wrap py-24 text-muted">
          No chapters have been published yet. The Owner publishes entries from the platform&apos;s changelog CMS (or run <code>npm run changelog:import</code>).
        </div>
      )}
    </>
  );
}
