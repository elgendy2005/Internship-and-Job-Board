'use client';

import { AnimatePresence, animate, motion, useInView } from 'motion/react';
import { RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { canTransition, endOfDayInZone, isApplicationWindowOpen, STATUS_PIPELINE, type ApplicationStatus } from '@ijb/shared';
import { ENFORCEMENT } from '@/story/doc';
import { featureByFile } from '@/story/evidence';
import { cn } from '@/lib/utils';
import { EASE, Panel, Rise, Source, Verdict, useReducedMotion } from '../ui';

/** The quoted values of a Gherkin step, e.g. `deadline is "2027-01-15" in "Africa/Cairo"` → ['2027-01-15', 'Africa/Cairo']. */
const quoted = (step: string) => [...step.matchAll(/"([^"]*)"/g)].map((m) => m[1] ?? '');

function cairoClock(d: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return {
    time: `${g('hour')}:${g('minute')}:${g('second')}`,
    date: `${g('day')} ${g('month')} ${g('year')}`,
  };
}

// ---- IJB-21 deadline ------------------------------------------------------------------------

/**
 * The deadline rule, driven by application_deadline.feature: the deadline date, time zone, the two
 * submission times and the refusal message all come from the feature file; the verdict comes from
 * the real shared functions endOfDayInZone + isApplicationWindowOpen.
 */
export function DeadlineClock() {
  const feature = featureByFile('application_deadline.feature');
  const [deadlineDate = '2027-01-15', tz = 'Africa/Cairo'] = quoted(feature?.background[0] ?? '');
  const scenarios = (feature?.scenarios ?? []).map((s) => {
    const when = s.steps.find((x) => x.startsWith('When')) ?? '';
    const then = s.steps.find((x) => x.startsWith('Then')) ?? '';
    return {
      name: s.name,
      at: quoted(when)[1] ?? '',
      then,
      message: then.includes('rejected') ? quoted(then)[0] : undefined,
    };
  });
  const closedMessage = scenarios.find((s) => s.message)?.message ?? '';
  const deadlineAt = useMemo(() => endOfDayInZone(deadlineDate, tz), [deadlineDate, tz]);
  const base = useMemo(() => Date.parse(scenarios.at(-1)?.at || '2027-01-16T00:00:00+02:00'), [scenarios]);
  const marks = scenarios.map((s) => ({
    ...s,
    v: Math.round((Date.parse(s.at) - base) / 60000),
  }));

  const [v, setV] = useState(marks[0]?.v ?? -1);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-20% 0px' });
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!inView || reduce) return;
    const c = animate(-5, 3, {
      duration: 2.6,
      ease: 'easeInOut',
      onUpdate: (x) => setV(Math.round(x)),
      onComplete: () => setV(marks[0]?.v ?? -1),
    });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reduce]);

  const now = new Date(base + v * 60000);
  const open = isApplicationWindowOpen(deadlineAt, now);
  const clock = cairoClock(now);

  return (
    <Panel label={`IJB-21 · deadline ${deadlineDate}, ${tz}`} className="flex flex-col">
      <div ref={ref} className="flex items-end justify-between gap-4">
        <div>
          <p className="font-mono text-4xl tracking-tight tabular-nums sm:text-5xl" aria-live="polite">
            {clock.time}
          </p>
          <p className="mt-1 text-[13px] text-muted">{clock.date} · Cairo time</p>
        </div>
        <Verdict ok={open}>{open ? 'Application accepted' : 'Refused'}</Verdict>
      </div>
      <label className="mt-6 block">
        <span className="sr-only">Submission time</span>
        <input
          type="range"
          min={-5}
          max={5}
          step={1}
          value={v}
          onChange={(e) => setV(Number(e.target.value))}
          className="w-full accent-[var(--paper)]"
          data-testid="deadline-slider"
        />
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        {marks.map((m) => (
          <button
            key={m.at}
            type="button"
            onClick={() => setV(m.v)}
            className={cn('rounded-full border px-2.5 py-1 text-[11px] transition-colors', v === m.v ? 'border-paper text-paper' : 'border-line text-faint hover:text-paper')}
          >
            Scenario: {m.name}
          </button>
        ))}
      </div>
      <p className={cn('mt-4 min-h-10 text-[13.5px] leading-snug', open ? 'text-teal' : 'text-rose')}>
        {open ? 'Then the application is created with status “APPLIED”.' : `“${closedMessage}”`}
      </p>
      <Source className="mt-auto pt-2">features/application_deadline.feature · shared/src/deadline.ts</Source>
    </Panel>
  );
}

// ---- IJB-20 one application per posting --------------------------------------------------

/** Plays duplicate_application.feature: apply, apply again (refused), apply to a second posting (allowed). */
export function DuplicateDemo() {
  const feature = featureByFile('duplicate_application.feature');
  const first = feature?.scenarios[0];
  const second = feature?.scenarios[1];
  const message = quoted(first?.steps.find((s) => s.includes('rejected with')) ?? '')[0] ?? '';
  const secondDeadline = quoted(second?.steps.find((s) => s.includes('second approved internship')) ?? '')[0] ?? '';
  const steps = [
    {
      label: 'Apply to internship A',
      gherkin: 'And the student has already applied to the internship',
      target: 'A' as const,
      ok: true,
      note: 'Status “APPLIED”',
    },
    {
      label: 'Apply to internship A again',
      gherkin: first?.steps.find((s) => s.startsWith('When')) ?? '',
      target: 'A' as const,
      ok: false,
      note: `“${message}”`,
    },
    {
      label: 'Apply to internship B',
      gherkin: second?.steps.find((s) => s.startsWith('When')) ?? '',
      target: 'B' as const,
      ok: true,
      note: 'Status “APPLIED” · 2 applications in total',
    },
  ];
  const [step, setStep] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: '-20% 0px' });
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || !inView || step >= steps.length - 1) return;
    const t = setTimeout(() => setStep((s) => s + 1), step < 0 ? 500 : 1700);
    return () => clearTimeout(t);
  }, [inView, step, steps.length, reduce]);
  const at = reduce ? steps.length - 1 : step;

  const count = (t: 'A' | 'B') => steps.slice(0, at + 1).filter((s) => s.target === t && s.ok).length;
  const current = steps[at];

  return (
    <Panel label="IJB-20 · one application per posting" className="flex flex-col">
      <div ref={ref} className="grid grid-cols-2 gap-3">
        {(['A', 'B'] as const).map((t) => (
          <div key={t} className={cn('rounded-xl border p-3 transition-colors', current?.target === t ? (current.ok ? 'border-teal/60' : 'border-rose/60') : 'border-line')}>
            <p className="text-[13px] font-medium">Internship {t}</p>
            <p className="meta mt-0.5">{t === 'B' && secondDeadline ? `deadline ${secondDeadline}` : 'deadline 2027-01-31'}</p>
            <p className="mt-3 font-mono text-2xl tabular-nums">{count(t)}</p>
            <p className="text-[11px] text-faint">application{count(t) === 1 ? '' : 's'}</p>
          </div>
        ))}
      </div>
      <ol className="mt-4 flex flex-col gap-1.5">
        {steps.map((s, i) => (
          <li
            key={s.label}
            className={cn(
              'flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-[13px] transition-opacity',
              i <= at ? 'text-paper' : 'text-faint',
              i === at && 'bg-ink-3',
            )}
          >
            <span>{s.label}</span>
            {i <= at ? <Verdict ok={s.ok} /> : <span className="meta">waiting</span>}
          </li>
        ))}
      </ol>
      <div className="mt-3 min-h-14">
        <AnimatePresence mode="wait">
          {current ? (
            <motion.div key={at} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: EASE }}>
              <p className="font-mono text-[11.5px] leading-snug text-faint">{current.gherkin}</p>
              <p className={cn('mt-1 text-[13.5px]', current.ok ? 'text-teal' : 'text-rose')}>{current.note}</p>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
      <div className="mt-auto flex items-center justify-between pt-2">
        <Source className="mt-0">features/duplicate_application.feature · unique index (student, internship)</Source>
        <button type="button" onClick={() => setStep(-1)} className="rounded-full p-1.5 text-faint hover:text-paper" aria-label="Replay">
          <RotateCcw className="size-3.5" />
        </button>
      </div>
    </Panel>
  );
}

// ---- IJB-24/25 forward-only status ---------------------------------------------------------

const NODE: Record<ApplicationStatus, { x: number; y: number; label: string }> = {
  APPLIED: { x: 60, y: 50, label: 'Applied' },
  SHORTLISTED: { x: 200, y: 50, label: 'Shortlisted' },
  INTERVIEW: { x: 340, y: 50, label: 'Interview' },
  OFFER: { x: 480, y: 50, label: 'Offer' },
  REJECTED: { x: 270, y: 165, label: 'Rejected' },
};
const ALL: ApplicationStatus[] = [...STATUS_PIPELINE, 'REJECTED'];

/**
 * The status state machine. Replays the 9 Examples rows of status_transitions.feature; each attempt
 * is judged by the real canTransition() and compared with the scenario's expected result. Click a
 * status, then another, to try any move yourself.
 */
export function StateMachine() {
  const feature = featureByFile('status_transitions.feature');
  const outline = feature?.scenarios.find((s) => s.examples);
  const rows = (outline?.examples?.rows ?? []).map(([from, to, result]) => ({
    from: from as ApplicationStatus,
    to: to as ApplicationStatus,
    expected: result === 'accepted',
  }));

  const [i, setI] = useState(-1);
  const [manual, setManual] = useState<{
    from: ApplicationStatus;
    to?: ApplicationStatus;
  } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: '-15% 0px' });
  const reduce = useReducedMotion();
  useEffect(() => {
    if (manual || !inView || reduce) return;
    const t = setTimeout(() => setI((x) => (x + 1) % rows.length), i < 0 ? 400 : 1500);
    return () => clearTimeout(t);
  }, [inView, i, rows.length, manual, reduce]);

  const attempt = manual?.to
    ? {
        from: manual.from,
        to: manual.to,
        expected: undefined as boolean | undefined,
      }
    : (rows[i] ?? null);
  const ok = attempt ? canTransition(attempt.from, attempt.to) : null;

  const pick = (s: ApplicationStatus) => {
    if (!manual || manual.to) setManual({ from: s });
    else if (s !== manual.from) setManual({ from: manual.from, to: s });
  };

  const allowed: [ApplicationStatus, ApplicationStatus][] = [];
  for (const f of ALL) for (const t of ALL) if (canTransition(f, t)) allowed.push([f, t]);

  return (
    <Panel label="IJB-24 · IJB-25 · forward-only status" className="lg:col-span-2">
      <div ref={ref} className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div>
          <svg viewBox="0 0 540 210" className="w-full" role="img" aria-label="Application status state machine">
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" fill="context-stroke" />
              </marker>
            </defs>
            {allowed.map(([f, t]) => (
              <line key={f + t} x1={NODE[f].x} y1={NODE[f].y} x2={NODE[t].x} y2={NODE[t].y} stroke="var(--dash)" strokeDasharray="4 4" />
            ))}
            <AnimatePresence>
              {attempt ? (
                <motion.path
                  key={`${attempt.from}-${attempt.to}-${i}`}
                  d={edgePath(attempt.from, attempt.to)}
                  fill="none"
                  stroke={ok ? 'var(--teal)' : 'var(--rose)'}
                  strokeWidth={2}
                  strokeDasharray={ok ? undefined : '6 5'}
                  markerEnd="url(#arrow)"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6, ease: EASE }}
                />
              ) : null}
            </AnimatePresence>
            {ALL.map((s) => {
              const n = NODE[s];
              const isFrom = attempt?.from === s || manual?.from === s;
              const isTo = attempt?.to === s;
              return (
                <g key={s} onClick={() => pick(s)} className="cursor-pointer" role="button" aria-label={`Status ${n.label}`}>
                  <rect
                    x={n.x - 52}
                    y={n.y - 17}
                    width={104}
                    height={34}
                    rx={17}
                    fill="var(--ink)"
                    stroke={isTo ? (ok ? 'var(--teal)' : 'var(--rose)') : isFrom ? 'var(--paper)' : 'var(--line)'}
                    strokeWidth={isFrom || isTo ? 1.6 : 1}
                  />
                  <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="12.5" fill="var(--paper)" fontWeight={500}>
                    {n.label}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="mt-2 text-[12.5px] text-faint">
            {manual
              ? manual.to
                ? 'Your move, judged by canTransition(). Click a status to start again.'
                : `From ${NODE[manual.from].label}: now click where to move.`
              : 'Try it: click a status, then another.'}
            {manual ? (
              <button type="button" className="ms-2 underline underline-offset-4 hover:text-paper" onClick={() => setManual(null)}>
                Resume the scenario replay
              </button>
            ) : null}
          </p>
        </div>
        <div>
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="meta text-start">
                <th className="py-1 text-start font-medium">From</th>
                <th className="py-1 text-start font-medium">To</th>
                <th className="py-1 text-end font-medium">canTransition()</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, k) => {
                const res = canTransition(r.from, r.to);
                const on = !manual && k === i;
                return (
                  <tr key={k} className={cn('border-t border-line transition-colors', on ? 'bg-ink-3' : '')}>
                    <td className="py-1.5 font-mono text-[11.5px]">{r.from}</td>
                    <td className="py-1.5 font-mono text-[11.5px]">{r.to}</td>
                    <td className="py-1.5 text-end">
                      <span className={cn('font-medium', res ? 'text-teal' : 'text-rose')}>{res ? 'allowed' : 'refused'}</span>
                      <span className="ms-1.5 text-faint" title="Matches the expected result in the feature file">
                        {res === r.expected ? '= scenario' : '≠ scenario'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Source>features/status_transitions.feature (Scenario Outline, {rows.length} examples) · shared/src/application-status.ts</Source>
        </div>
      </div>
    </Panel>
  );
}

function edgePath(from: ApplicationStatus, to: ApplicationStatus) {
  const a = NODE[from];
  const b = NODE[to];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const pad = 54;
  const sx = a.x + (dx / len) * (Math.abs(dy) > 20 ? 24 : pad);
  const sy = a.y + (dy / len) * (Math.abs(dy) > 20 ? 17 : 0);
  const ex = b.x - (dx / len) * (Math.abs(dy) > 20 ? 24 : pad);
  const ey = b.y - (dy / len) * (Math.abs(dy) > 20 ? 17 : 0);
  // Backward or skipping moves curve above the row so they are visibly "not on the path".
  const curve = dy === 0 && (dx < 0 || Math.abs(dx) > 150) ? -Math.min(70, Math.abs(dx) / 3) : 0;
  const mx = (sx + ex) / 2;
  const my = (sy + ey) / 2 + curve;
  return `M${sx} ${sy} Q${mx} ${my} ${ex} ${ey}`;
}

// ---- §7 where each rule lives ---------------------------------------------------------------

export function Enforcement() {
  return (
    <ul className="mt-10 divide-y divide-line border-y border-line">
      {ENFORCEMENT.map((r, i) => (
        <Rise as="li" key={r.rule} delay={i * 0.04} className="grid gap-1 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] sm:gap-6">
          <div>
            <p className="text-[14px] font-medium">{r.rule}</p>
            <p className="mt-0.5 font-mono text-[11.5px] text-faint">{r.where}</p>
          </div>
          <p className="text-[14px] leading-relaxed text-muted">{r.how}</p>
        </Rise>
      ))}
    </ul>
  );
}
