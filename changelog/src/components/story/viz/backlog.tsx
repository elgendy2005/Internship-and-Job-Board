'use client';

import { motion } from 'motion/react';
import { JIRA_BASE_URL, STORIES } from '@ijb/shared';
import { ACTIVITIES, ESTIMATION, PENDING } from '@/story/doc';
import { cn } from '@/lib/utils';
import { CountUp, EASE, Panel, Pending, Rise, Source, useReducedMotion } from '../ui';

const mvp = STORIES.filter((s) => s.mvp);
const post = STORIES.filter((s) => !s.mvp);
const sum = (list: readonly { points: number }[]) => list.reduce((n, s) => n + s.points, 0);

/** §4 The story map: 15 stories settle under the five activities; IJB-9 sits below the MVP line. */
export function StoryMap() {
  const reduce = useReducedMotion();
  return (
    <div className="mt-12" data-testid="viz-story-map">
      <div className="overflow-x-auto pb-2 [scrollbar-width:thin]">
        <div className="grid min-w-[760px] grid-cols-5 gap-3">
          {ACTIVITIES.map((a, col) => (
            <div key={a}>
              <p className="meta">0{col + 1}</p>
              <p className="mt-0.5 border-b border-line pb-2 text-[13px] font-medium">{a}</p>
            </div>
          ))}
          {ACTIVITIES.map((a, col) => (
            <div key={`${a}-mvp`} className="flex flex-col gap-2 pt-1">
              {mvp
                .filter((s) => s.epic === a)
                .map((s, row) => (
                  <StoryCard key={s.id} s={s} delay={reduce ? 0 : col * 0.08 + row * 0.06} />
                ))}
            </div>
          ))}
          <div className="relative col-span-5 my-2 flex items-center gap-3">
            <motion.div
              className="h-px flex-1 origin-left dash-x"
              initial={reduce ? false : { scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 1, ease: EASE, delay: 0.6 }}
            />
            <span className="meta shrink-0">MVP line</span>
          </div>
          {ACTIVITIES.map((a) => (
            <div key={`${a}-post`} className="flex flex-col gap-2">
              {post
                .filter((s) => s.epic === a)
                .map((s) => (
                  <StoryCard key={s.id} s={s} delay={reduce ? 0 : 0.9} dim />
                ))}
            </div>
          ))}
        </div>
      </div>
      <dl className="mt-8 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line">
        {[
          ['MVP', mvp.length, sum(mvp)],
          ['Post-MVP', post.length, sum(post)],
          ['Total', STORIES.length, sum(STORIES)],
        ].map(([label, n, sp]) => (
          <div key={label as string} className="bg-ink p-4">
            <dt className="meta">{label}</dt>
            <dd className="mt-1.5 flex items-baseline gap-3">
              <span className="font-display text-3xl">
                <CountUp value={n as number} />
              </span>
              <span className="text-sm text-muted">
                stories · <CountUp value={sp as number} /> SP
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <Source>Documentation §4 · shared/src/stories.ts (the same list the platform uses) · Miro story map</Source>
    </div>
  );
}

function StoryCard({ s, delay, dim }: { s: (typeof STORIES)[number]; delay: number; dim?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.a
      href={`${JIRA_BASE_URL}${s.id}`}
      target="_blank"
      rel="noopener noreferrer"
      initial={reduce ? false : { opacity: 0, y: -14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-10% 0px' }}
      transition={{ duration: 0.5, ease: EASE, delay }}
      className={cn('group block rounded-xl border border-line bg-ink p-3 transition-colors hover:border-paper/40', dim && 'border-dashed')}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] text-faint group-hover:text-paper">{s.id}</span>
        <span className="rounded-full bg-ink-3 px-1.5 text-[11px] font-medium tabular-nums">{s.points}</span>
      </div>
      <p className="mt-1.5 text-[12.5px] leading-snug">{s.title}</p>
    </motion.a>
  );
}

/** §5.2 Relative estimation against IJB-10 (2 SP), then the forecast per Sprint. */
export function Estimation() {
  const reduce = useReducedMotion();
  const sorted = [...STORIES].sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
  const max = Math.max(...ESTIMATION.scale);
  const sprints = [1, 2, 3, 4].map((n) => ({
    n,
    sp: sum(STORIES.filter((s) => s.plannedSprint === n)),
  }));
  const avg = sum(mvp) / 3;
  const top = Math.max(...sprints.map((s) => s.sp), 24);

  return (
    <div className="mt-12 grid gap-6 lg:grid-cols-2" data-testid="viz-estimation">
      <Panel label="Fibonacci scale · reference story">
        <div className="flex gap-2">
          {ESTIMATION.scale.map((n, i) => {
            const ref = n === ESTIMATION.reference.points;
            return (
              <motion.div
                key={n}
                initial={reduce ? false : { rotateY: 90, opacity: 0 }}
                whileInView={{ rotateY: 0, opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, ease: EASE, delay: i * 0.08 }}
                className={cn(
                  'flex aspect-[3/4] flex-1 flex-col items-center justify-center rounded-lg border text-lg font-semibold tabular-nums',
                  ref ? 'border-paper bg-paper text-ink' : 'border-line',
                )}
              >
                {n}
                {ref ? <span className="mt-0.5 font-mono text-[9px] font-medium">{ESTIMATION.reference.id}</span> : null}
              </motion.div>
            );
          })}
        </div>
        <p className="mt-4 text-[13.5px] leading-relaxed text-muted">
          <span className="text-paper">
            {ESTIMATION.reference.id} {ESTIMATION.reference.title}
          </span>{' '}
          was the reference: {ESTIMATION.reference.why}. Every other story was sized relative to it.
        </p>
        <ul className="mt-5 flex flex-col gap-1">
          {sorted.map((s, i) => (
            <li key={s.id} className="grid grid-cols-[52px_minmax(0,1fr)_22px] items-center gap-2 text-[11.5px]">
              <span className="font-mono text-faint">{s.id}</span>
              <span className="relative h-2 rounded-full bg-ink-3">
                <motion.span
                  className={cn('absolute inset-y-0 start-0 rounded-full', s.id === ESTIMATION.reference.id ? 'bg-paper' : s.mvp ? 'bg-muted' : 'bg-tick')}
                  initial={reduce ? false : { width: 0 }}
                  whileInView={{ width: `${(s.points / max) * 100}%` }}
                  viewport={{ once: true }}
                  transition={{
                    duration: 0.7,
                    ease: EASE,
                    delay: 0.2 + i * 0.03,
                  }}
                  style={reduce ? { width: `${(s.points / max) * 100}%` } : undefined}
                />
                <span
                  aria-hidden
                  className="absolute inset-y-[-3px] border-s border-dashed border-paper/50"
                  style={{
                    left: `${(ESTIMATION.reference.points / max) * 100}%`,
                  }}
                />
              </span>
              <span className="text-end tabular-nums">{s.points}</span>
            </li>
          ))}
        </ul>
        <Source>docs/requirements/estimation.md (13 Nov 2026) · Documentation §5.2</Source>
      </Panel>

      <Panel label="Forecast · planned story points per Sprint">
        <div className="relative flex h-56 items-end gap-4 border-b border-line ps-1">
          <div aria-hidden className="absolute inset-x-0 z-10 border-t border-dashed border-paper/60" style={{ bottom: `${(avg / top) * 100}%` }} />
          {sprints.map((s, i) => (
            <div key={s.n} className="flex h-full flex-1 flex-col justify-end">
              <span className="mb-1 text-center text-sm font-medium tabular-nums">{s.sp}</span>
              <motion.div
                className={cn('rounded-t-md', s.n === 4 ? 'border border-dashed border-tick bg-transparent' : 'bg-paper/85')}
                initial={reduce ? false : { height: 0 }}
                whileInView={{ height: `${(s.sp / top) * 100}%` }}
                viewport={{ once: true }}
                transition={{
                  duration: 0.8,
                  ease: EASE,
                  delay: 0.15 + i * 0.1,
                }}
                style={reduce ? { height: `${(s.sp / top) * 100}%` } : undefined}
              />
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-4 ps-1">
          {sprints.map((s) => (
            <span key={s.n} className="meta flex-1 text-center">
              Sprint {s.n}
            </span>
          ))}
        </div>
        <p className="meta mt-3 flex items-center gap-2">
          <span className="w-5 border-t border-dashed border-paper/60" /> MVP average ≈ {avg.toFixed(1)} SP per Sprint (55 SP over Sprints 1–3)
        </p>
        <p className="mt-4 text-[13.5px] leading-relaxed text-muted">{ESTIMATION.forecast}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-faint">Actual velocity:</span>
          <Pending>{PENDING.velocity}</Pending>
        </div>
        <Source>docs/requirements/forecast.md · shared/src/stories.ts (plannedSprint)</Source>
      </Panel>
    </div>
  );
}

export function Backlog() {
  return (
    <>
      <StoryMap />
      <Rise className="mt-6 max-w-2xl text-[14px] text-muted">
        Each story is written as “As a … I want … so that …” with Given–When–Then acceptance criteria in Jira and in docs/requirements/stories.md.
      </Rise>
    </>
  );
}
