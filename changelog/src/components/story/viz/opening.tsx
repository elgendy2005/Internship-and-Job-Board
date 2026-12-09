'use client';

import { motion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { ArrowDown, Building2, GraduationCap, Landmark, Mail, MessagesSquare, Send } from 'lucide-react';
import { useRef } from 'react';
import { COURSE, EPICS, SCATTERED, USERS } from '@/story/doc';
import { cn } from '@/lib/utils';
import { CountUp, Rise, useReducedMotion } from '../ui';

export interface Milestone {
  date: string;
  label: string;
  detail: string;
}

/** Opening: title, the real dates of the project on a horizontal Lifeline rail, and key figures. */
export function Opening({
  summary,
  team,
  milestones,
  figures,
}: {
  summary: string;
  team: { name: string; role: string }[];
  milestones: Milestone[];
  figures: { label: string; value: number; note?: string }[];
}) {
  return (
    <div className="pt-14 pb-10 sm:pt-20">
      <p className="meta lifeline-marker-intro ps-8">
        {COURSE.code} · {COURSE.name} · {COURSE.group}
      </p>
      <h1 className="lifeline-marker-intro mt-6 max-w-5xl ps-8 font-display text-[38px] leading-[1.02] break-words text-balance [animation-delay:80ms] sm:text-7xl lg:text-[92px]">
        How we built the Internship &amp; Job&nbsp;Board.
      </h1>
      <p className="lifeline-marker-intro mt-8 max-w-2xl ps-8 text-lg leading-relaxed text-muted text-pretty [animation-delay:160ms]">{summary}</p>

      <ul className="lifeline-marker-intro mt-10 flex flex-wrap gap-x-6 gap-y-2 ps-8 text-sm [animation-delay:240ms]">
        {team.map((m) => (
          <li key={m.name}>
            {m.name} <span className="text-faint">· {m.role}</span>
          </li>
        ))}
      </ul>

      <dl className="lifeline-marker-intro mt-8 grid max-w-4xl grid-cols-2 gap-x-6 gap-y-4 ps-8 [animation-delay:280ms] sm:grid-cols-4" data-testid="course-details">
        {[
          ['Course', COURSE.name],
          ['Course code', COURSE.code],
          ['Instructor', COURSE.instructor],
          ['Teaching assistants', COURSE.teachingAssistants.join(' · ')],
        ].map(([label, value]) => (
          <div key={label} className="border-s border-line ps-3">
            <dt className="meta">{label}</dt>
            <dd className="mt-0.5 text-[14px] font-medium">{value}</dd>
          </div>
        ))}
      </dl>

      {/* Horizontal lifeline of the real dates. */}
      <div className="mt-16 overflow-x-auto ps-8 pb-2 [scrollbar-width:none]" data-testid="hero-timeline" tabIndex={0} role="region" aria-label="Project timeline">
        <div className="relative flex w-max min-w-full items-start">
          <div aria-hidden className="absolute inset-x-0 top-[2.5rem] h-px origin-left dash-x [animation:lifeline-rail-draw-x_1.2s_cubic-bezier(0.22,1,0.36,1)_both]" />
          {milestones.map((m, i) => (
            <div key={m.date + m.label} className="lifeline-marker-intro relative w-[220px] shrink-0 pe-8" style={{ animationDelay: `${300 + i * 110}ms` }}>
              <p className="meta">{m.date}</p>
              <span aria-hidden className="absolute start-0 top-[2.5rem] h-[10px] w-px -translate-y-1/2 bg-tick" />
              <p className="mt-9 text-[15px] leading-5 font-medium">{m.label}</p>
              <p className="mt-1.5 text-[13.5px] leading-[1.5] text-muted">{m.detail}</p>
            </div>
          ))}
        </div>
      </div>

      <dl className="mt-14 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line ms-8 sm:grid-cols-3 lg:grid-cols-6" data-testid="hero-stats">
        {figures.map((f) => (
          <div key={f.label} className="bg-ink p-4 sm:p-5">
            <dt className="meta">{f.label}</dt>
            <dd className="mt-2">
              <span className="font-display text-3xl sm:text-4xl">
                <CountUp value={f.value} />
              </span>
              {f.note ? <span className="mt-1 block text-[11px] text-faint">{f.note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>

      <a href="#problem" className="group mt-14 ms-8 inline-flex items-center gap-3 text-sm text-muted hover:text-paper">
        <span className="flex size-9 items-center justify-center rounded-full border border-line transition-colors group-hover:border-paper/50">
          <ArrowDown className="size-4 animate-bounce motion-reduce:animate-none" />
        </span>
        Scroll to follow the story
      </a>
    </div>
  );
}

// ---- §2 Problem → one board ---------------------------------------------------------------

const ICONS = [MessagesSquare, Mail, Send, Landmark, Mail, MessagesSquare, Building2];
/** Deterministic scatter positions (percent of the stage) and tilt for each channel card. */
const SCATTER = [
  [6, 10, -8],
  [62, 4, 6],
  [30, 30, -3],
  [74, 44, 9],
  [4, 58, 5],
  [44, 66, -7],
  [70, 78, 3],
] as const;

function ScatterCard({ i, p, label }: { i: number; p: MotionValue<number>; label: string }) {
  const [x0, y0, r0] = SCATTER[i % SCATTER.length]!;
  const left = useTransform(p, [0, 0.75], [`${x0}%`, '38%']);
  const top = useTransform(p, [0, 0.75], [`${y0}%`, '42%']);
  const rotate = useTransform(p, [0, 0.75], [r0, 0]);
  const opacity = useTransform(p, [0.55, 0.8], [1, 0]);
  const scale = useTransform(p, [0, 0.75], [1, 0.7]);
  const Icon = ICONS[i % ICONS.length]!;
  return (
    <motion.div
      style={{ left, top, rotate, opacity, scale }}
      className="absolute flex w-[44%] max-w-[210px] items-center gap-2.5 rounded-xl border border-line bg-ink px-3 py-2.5 shadow-[0_12px_30px_-18px_rgba(0,0,0,0.35)] sm:w-[30%]"
    >
      <Icon className="size-4 shrink-0 text-faint" />
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium">{label}</span>
        <span className="block truncate text-[11px] text-faint">“Internship opening…”</span>
      </span>
    </motion.div>
  );
}

/** Openings scattered across channels converge into one trusted board as the reader scrolls. */
export function ScatteredToBoard() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 80%', 'center 40%'],
  });
  const board = useTransform(scrollYProgress, [0.6, 0.9], [0, 1]);
  const boardY = useTransform(scrollYProgress, [0.6, 0.9], [16, 0]);
  return (
    <div ref={ref} className="relative mt-12 h-[420px] overflow-hidden rounded-2xl border border-line bg-ink-2/50 grain sm:h-[460px]" data-testid="viz-problem">
      <p className="meta absolute start-5 top-4">Before: openings spread across channels</p>
      {!reduce && SCATTERED.map((label, i) => <ScatterCard key={label + i} i={i} p={scrollYProgress} label={label} />)}
      <motion.div
        style={reduce ? undefined : { opacity: board, y: boardY }}
        className="absolute inset-x-6 top-1/2 mx-auto max-w-md -translate-y-1/2 rounded-2xl border border-line bg-ink p-4 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.4)]"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Internship &amp; Job Board</p>
          <span className="meta">one trusted, shared view</span>
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          {['Approved by the Career Office', 'Apply once with a CV link', 'Live status of every application'].map((t, i) => (
            <li key={t} className="flex items-center justify-between rounded-lg border border-line px-3 py-2 text-[13px]">
              <span>{t}</span>
              <span className={cn('size-1.5 rounded-full', i === 2 ? 'bg-teal' : 'bg-tick')} />
            </li>
          ))}
        </ul>
      </motion.div>
    </div>
  );
}

const USER_ICONS = [GraduationCap, Building2, Landmark];
export function Users() {
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-3">
      {USERS.map((u, i) => {
        const Icon = USER_ICONS[i]!;
        return (
          <Rise as="li" key={u.role} delay={i * 0.08} className="rounded-2xl border border-line p-5">
            <Icon className="size-5 text-faint" />
            <p className="mt-4 font-medium">{u.role}</p>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{u.goal}</p>
          </Rise>
        );
      })}
    </ul>
  );
}

// ---- §3.1 Four epics as one flow ----------------------------------------------------------

const STATUS_STEPS = ['Applied', 'Shortlisted', 'Interview', 'Offer'];

/** One internship travels from the company to the recruiter's decision as the reader scrolls. */
export function EpicFlow() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 75%', 'end 45%'],
  });
  const tokenLeft = useTransform(scrollYProgress, [0.05, 0.8], ['0%', '100%']);
  return (
    <div ref={ref} className="mt-12" data-testid="viz-epics">
      <div className="relative hidden h-10 md:block">
        <div className="absolute inset-x-[12.5%] top-1/2 dash-x" />
        <div className="absolute inset-x-[12.5%] top-1/2">
          <motion.div style={{ left: reduce ? '100%' : tokenLeft }} className="absolute -translate-x-1/2 -translate-y-1/2">
            <span className="flex items-center gap-1.5 rounded-full border border-line bg-ink px-2.5 py-1 text-[11px] font-medium shadow-sm">
              <span className="size-1.5 rounded-full bg-teal" /> Internship
            </span>
          </motion.div>
        </div>
      </div>
      <ol className="grid gap-4 md:grid-cols-4">
        {EPICS.map((e, i) => (
          <EpicNode key={e.actor} i={i} p={scrollYProgress} actor={e.actor} action={e.action} last={i === EPICS.length - 1} reduce={!!reduce} />
        ))}
      </ol>
    </div>
  );
}

function EpicNode({ i, p, actor, action, last, reduce }: { i: number; p: MotionValue<number>; actor: string; action: string; last: boolean; reduce: boolean }) {
  const at = 0.05 + (i / 3) * 0.75;
  // Progress is shown with the border and a marker, never by dimming text (it must stay readable).
  const border = useTransform(p, [at - 0.02, at], ['var(--line)', 'var(--paper)']);
  const mark = useTransform(p, [at - 0.02, at], [0, 1]);
  return (
    <motion.li style={reduce ? undefined : { borderColor: border }} className="relative rounded-2xl border border-line bg-ink p-4">
      <motion.span aria-hidden style={{ scale: reduce ? 1 : mark }} className="absolute end-4 top-4 size-2 rounded-full bg-teal" />
      <p className="meta">Epic {i + 1}</p>
      <p className="mt-2 font-medium">{actor}</p>
      <p className="mt-1 text-[14px] leading-relaxed text-muted">{action}</p>
      {last ? (
        <div className="mt-3 flex flex-wrap gap-1">
          {STATUS_STEPS.map((s, j) => (
            <StatusChip key={s} p={p} at={0.82 + j * 0.04} label={s} reduce={reduce} />
          ))}
        </div>
      ) : null}
    </motion.li>
  );
}

function StatusChip({ p, at, label, reduce }: { p: MotionValue<number>; at: number; label: string; reduce: boolean }) {
  const border = useTransform(p, [at - 0.03, at], ['var(--line)', 'var(--teal)']);
  return (
    <motion.span style={reduce ? undefined : { borderColor: border }} className="rounded-full border border-line px-2 py-0.5 text-[11px]">
      {label}
    </motion.span>
  );
}
