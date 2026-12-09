'use client';

import { useInView } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { ChangelogEntryView } from '@ijb/shared';
import { AI_EXAMPLE, AI_INTRO, AI_RULES, DEPLOYED, DOCKER_NOTE, docUrl, FEEDBACK, LESSONS, PENDING, RETRO_4, ROLLBACK, RUN_LOCALLY } from '@/story/doc';
import { imageSrc } from '@/lib/images';
import { cn, formatCalendarDate, pad2 } from '@/lib/utils';
import { Panel, Rise, Source, useReducedMotion } from '../ui';

// ---- Building it: the published chapters on the lifeline ----------------------------------

/** Every published chapter as a marker: date, title, summary, one screenshot, link to the full chapter. */
export function ChapterTimeline({ entries }: { entries: ChangelogEntryView[] }) {
  if (!entries.length) {
    return (
      <Panel className="mt-10">
        <p className="text-[14px] text-muted">
          The chapters are served by the platform API, which is not reachable right now. Start it with npm run dev to see every chapter here.
        </p>
      </Panel>
    );
  }
  return (
    <ol className="mt-12 flex flex-col" data-testid="chapter-timeline">
      {entries.map((e, i) => {
        const img = e.images.find((x) => x.type === 'after' || x.type === 'final') ?? e.images[0];
        return (
          <Rise as="li" key={e.id} className="relative border-t border-line py-8 first:border-t-0" delay={Math.min(i, 3) * 0.03}>
            <article id={`chapter-${e.slug}`} className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:gap-8" data-testid="chapter">
              <div>
                <p className="meta">
                  Chapter {pad2(e.chapter)} · {formatCalendarDate(e.date)} · Sprint {e.sprint} {e.workStatus === 'in_progress' ? '· in progress' : ''}
                </p>
                {e.tagline ? <p className="mt-2 text-[14px] text-faint italic">{e.tagline}</p> : null}
                <h3 className="mt-1 text-xl leading-snug font-semibold tracking-tight">{e.title}</h3>
                <p className="mt-2 line-clamp-4 text-[14px] leading-relaxed text-muted">{e.summary}</p>
                {e.storyIds.length ? (
                  <p className="mt-3 flex flex-wrap gap-1">
                    {e.storyIds.map((id) => (
                      <span key={id} className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-muted">
                        {id}
                      </span>
                    ))}
                  </p>
                ) : null}
                <Link href={`/features/${e.slug}`} className="mt-4 inline-flex items-center gap-1 text-[13px] text-muted hover:text-paper">
                  Open the chapter <ArrowUpRight className="size-3.5" />
                </Link>
              </div>
              {img ? (
                <Link href={`/features/${e.slug}`} className="group relative block overflow-hidden rounded-xl border border-line bg-ink-2" style={{ aspectRatio: '16 / 10' }}>
                  <Image
                    src={imageSrc(img)}
                    alt={img.alt}
                    fill
                    sizes="(min-width: 768px) 40vw, 90vw"
                    className="object-cover object-top transition-transform duration-700 group-hover:scale-[1.02]"
                  />
                </Link>
              ) : null}
            </article>
          </Rise>
        );
      })}
    </ol>
  );
}

// ---- §9 Run & deploy ----------------------------------------------------------------------

/** The documented local run, typed out like a terminal session. */
export function RunTerminal() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-20% 0px' });
  const reduce = useReducedMotion();
  const [chars, setChars] = useState(0);
  const script = RUN_LOCALLY.map((c) => c.cmd);
  const total = script.reduce((n, c) => n + c.length + 1, 0);
  const starts = script.reduce<number[]>((acc, c, i) => [...acc, i === 0 ? 0 : acc[i - 1]! + script[i - 1]!.length + 1], []);
  useEffect(() => {
    if (reduce || !inView || chars >= total) return;
    const t = setTimeout(() => setChars((n) => n + 1), 28);
    return () => clearTimeout(t);
  }, [inView, chars, total, reduce]);
  const typed = reduce ? total : chars;
  return (
    <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div ref={ref} className="overflow-hidden rounded-2xl border border-line bg-[oklch(0.17_0_0)] text-[oklch(0.93_0_0)]">
        <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5">
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="size-2.5 rounded-full bg-white/15" />
          <span className="ms-2 font-mono text-[11px] text-white/60">ijb-platform</span>
        </div>
        <pre tabIndex={0} aria-label="Running the project locally" className="min-h-[260px] overflow-x-auto p-4 font-mono text-[12.5px] leading-6">
          {RUN_LOCALLY.map((c, i) => {
            const n = Math.max(0, Math.min(c.cmd.length, typed - starts[i]!));
            const done = n === c.cmd.length;
            return (
              <div key={c.cmd}>
                <span className="text-white/60">$ </span>
                {c.cmd.slice(0, n)}
                {n > 0 && !done ? <span className="ms-px inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-white/70" /> : null}
                {done && c.note ? <span className="block ps-4 text-white/60">{`# ${c.note}`}</span> : null}
              </div>
            );
          })}
        </pre>
      </div>
      <Panel label="Deployed application · §9.1">
        <ul className="flex flex-col gap-2 text-[14px]">
          <li>
            <span className="text-faint">Platform · </span>
            <ExternalLink href={DEPLOYED.platform}>{DEPLOYED.platform.replace('https://', '')}</ExternalLink>
          </li>
          <li>
            <span className="text-faint">Development Journey · </span>
            <ExternalLink href={DEPLOYED.journey}>{DEPLOYED.journey.replace('https://', '')}</ExternalLink>
          </li>
        </ul>
        <p className="mt-3 text-[13px] leading-relaxed text-faint">{DEPLOYED.hosting}</p>
        <p className="mt-4 text-[14px] leading-relaxed text-muted">
          <span className="text-paper">Rollback.</span> {ROLLBACK}
        </p>
        <p className="mt-3 text-[14px] leading-relaxed text-muted">
          <span className="text-paper">Docker.</span> {DOCKER_NOTE}
        </p>
        <Source>Documentation §9 · README.md · docker-compose.yml</Source>
      </Panel>
    </div>
  );
}

// ---- §12 AI tools -------------------------------------------------------------------------

export function AiUse() {
  return (
    <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel label="The four rules the team followed">
        <ol className="flex flex-col gap-3">
          {AI_RULES.map((r, i) => (
            <Rise as="li" key={r} delay={i * 0.07} className="flex gap-3 text-[14px] leading-relaxed">
              <span className="meta mt-0.5 shrink-0">{pad2(i + 1)}</span>
              {r}
            </Rise>
          ))}
        </ol>
      </Panel>
      <Panel label="How it was checked">
        <p className="text-[14px] leading-relaxed text-muted">{AI_INTRO}</p>
        <p className="mt-4 border-s-2 border-paper/40 ps-4 text-[14px] leading-relaxed">{AI_EXAMPLE}</p>
        <Source>
          Documentation §12 · <ExternalLink href={docUrl('docs/ai-log.md')}>docs/ai-log.md</ExternalLink>
        </Source>
      </Panel>
    </div>
  );
}

// ---- User feedback (9 Dec 2026) -------------------------------------------------------------

/** Who tested the deployed MVP, what they found, and the stories that came from it. */
export function UserFeedback() {
  return (
    <div className="mt-10 flex flex-col gap-6" data-testid="user-feedback">
      <p className="max-w-3xl text-[14px] leading-relaxed text-muted">{FEEDBACK.method}</p>
      <ol className="grid gap-4 lg:grid-cols-3">
        {FEEDBACK.users.map((u, i) => (
          <Rise as="li" key={u.name} delay={i * 0.06}>
            <Panel label={`${u.name} · ${FEEDBACK.date}`} className="h-full">
              <p className="text-[14px] font-medium leading-snug">{u.task}</p>
              <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                <span className="text-teal">Worked.</span> {u.worked}
              </p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-muted">
                <span className="text-rose">Did not.</span> {u.issue}
              </p>
            </Panel>
          </Rise>
        ))}
      </ol>
      <Panel label="Stories that came from the feedback">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="meta">
              <th className="py-1.5 text-start font-medium">Story</th>
              <th className="py-1.5 text-start font-medium">Points</th>
              <th className="py-1.5 text-start font-medium">Sprint</th>
              <th className="py-1.5 text-start font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {FEEDBACK.stories.map((st) => (
              <tr key={st.id} className="border-t border-line align-top" data-testid={`feedback-story-${st.id}`}>
                <td className="py-2 pe-3">
                  <span className="font-mono text-[11.5px] text-muted">{st.id}</span> {st.title}
                </td>
                <td className="py-2 tabular-nums">{st.points}</td>
                <td className="py-2 whitespace-nowrap">{st.sprint}</td>
                <td className="py-2 whitespace-nowrap">
                  <span className="rounded-full border border-line px-2 py-0.5 text-[11.5px] text-muted">{st.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="mt-5 flex flex-col gap-1.5 border-t border-line pt-4 text-[13.5px] leading-relaxed text-muted">
          {FEEDBACK.learned.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <Source>
          <ExternalLink href={docUrl('docs/project/feedback.md')}>docs/project/feedback.md</ExternalLink> · status as in the repository: a story is done only once merged
        </Source>
      </Panel>
    </div>
  );
}

// ---- Sprint 4 retrospective -----------------------------------------------------------------

export function Retrospective() {
  const columns = [
    { label: 'Start', items: RETRO_4.start },
    { label: 'Stop', items: RETRO_4.stop },
    { label: 'Continue', items: RETRO_4.continue },
  ];
  return (
    <div className="mt-10" data-testid="retro-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {columns.map((c, i) => (
          <Rise key={c.label} delay={i * 0.06}>
            <Panel label={`Sprint 4 · ${c.label}`} className="h-full">
              <ul className="flex flex-col gap-2 text-[13.5px] leading-snug">
                {c.items.map((t) => (
                  <li key={t} className="flex gap-2">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-paper/60" /> {t}
                  </li>
                ))}
              </ul>
            </Panel>
          </Rise>
        ))}
      </div>
      <Panel className="mt-4" label="Action item">
        <p className="text-[14px] leading-relaxed">{RETRO_4.action.text}</p>
        <p className="mt-1 text-[13px] text-faint">Owner: {RETRO_4.action.owner}</p>
        <Source>
          <ExternalLink href={docUrl('docs/project/retro-4.md')}>docs/project/retro-4.md</ExternalLink>
        </Source>
      </Panel>
    </div>
  );
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className="underline underline-offset-4 hover:text-paper" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

// ---- §13 Lessons and what is still open ---------------------------------------------------

export function Lessons() {
  return (
    <ol className="mt-10 flex flex-col">
      {LESSONS.map((l, i) => (
        <Lesson key={l} i={i} text={l} />
      ))}
    </ol>
  );
}

/** The lesson in the middle of the screen is highlighted; the others stay readable, just quieter. */
function Lesson({ i, text }: { i: number; text: string }) {
  const ref = useRef<HTMLLIElement>(null);
  const centred = useInView(ref, { margin: '-35% 0px -35% 0px' });
  return (
    <li ref={ref} className="grid grid-cols-[48px_minmax(0,1fr)] border-t border-line py-7 first:border-t-0">
      <span className="meta pt-2">{pad2(i + 1)}</span>
      <p className={cn('font-display text-2xl leading-snug text-balance transition-colors duration-500 sm:text-[28px]', centred ? 'text-paper' : 'text-faint')}>{text}</p>
    </li>
  );
}

export function StillOpen() {
  const items = [PENDING.roleRotation, PENDING.sprintDates, PENDING.velocity, PENDING.coverage, PENDING.release];
  return (
    <Panel className="mt-14" label="Still marked “to complete” in the documentation">
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((t) => (
          <li key={t} className={cn('flex items-start gap-2 text-[13.5px] leading-snug text-muted')}>
            <span className="mt-1.5 size-1.5 shrink-0 rounded-full border border-tick" /> {t}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-faint">This journey shows them as pending until the team records them; it never fills them in.</p>
    </Panel>
  );
}
