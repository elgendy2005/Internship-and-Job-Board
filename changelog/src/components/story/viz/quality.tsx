'use client';

import { motion, useInView } from 'motion/react';
import { Check, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CI_JOBS, CI_NOTE, PENDING, TEST_LEVELS } from '@/story/doc';
import { features, latestRun } from '@/story/evidence';
import { cn, formatCalendarDate } from '@/lib/utils';
import { CountUp, EASE, Panel, Pending, Source, useReducedMotion } from '../ui';

/** §8.1 The testing levels as a pyramid, sized and labelled with the latest recorded counts. */
export function TestPyramid() {
  const vitest = latestRun('vitest');
  const bdd = latestRun('bdd');
  const e2e = latestRun('e2e');
  const reduce = useReducedMotion();
  const counts: Record<string, { n?: number; unit: string; date?: string }> = {
    Static: { unit: '0 errors · 0 warnings allowed' },
    Unit: { n: vitest?.vitest.unit, unit: 'tests', date: vitest?.date },
    Integration: {
      n: vitest?.vitest.integration,
      unit: 'tests',
      date: vitest?.date,
    },
    'API HTTP': { n: vitest?.vitest.api, unit: 'tests', date: vitest?.date },
    BDD: {
      n: bdd?.bdd.scenarios,
      unit: `scenarios · ${bdd?.bdd.steps ?? '?'} steps`,
      date: bdd?.date,
    },
    'End-to-end': { n: e2e?.e2e.tests, unit: 'tests', date: e2e?.date },
  };
  const levels = [...TEST_LEVELS].reverse(); // top of the pyramid first
  return (
    <Panel label="§8.1 Testing levels · latest recorded run" className="mt-12">
      <div className="flex flex-col items-center gap-1.5" data-testid="viz-pyramid">
        {levels.map((l, i) => {
          const c = counts[l.level]!;
          const width = 38 + i * 12.4;
          return (
            <motion.div
              key={l.level}
              initial={reduce ? false : { opacity: 0, scaleX: 0.6 }}
              whileInView={{ opacity: 1, scaleX: 1 }}
              viewport={{ once: true, margin: '-10% 0px' }}
              transition={{
                duration: 0.6,
                ease: EASE,
                delay: (levels.length - i) * 0.08,
              }}
              style={{ width: `${width}%` }}
              className="flex items-center justify-between gap-3 rounded-lg border border-line bg-ink px-3 py-2"
            >
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">{l.level}</span>
                <span className="block truncate text-[11px] text-faint">{l.tool}</span>
              </span>
              <span className="shrink-0 text-end">
                {c.n !== undefined ? (
                  <span className="font-display text-xl">
                    <CountUp value={c.n} />
                  </span>
                ) : null}
                <span className="block text-[10.5px] text-faint">{c.unit}</span>
              </span>
            </motion.div>
          );
        })}
      </div>
      <Source>
        content/test-results.json — Vitest and Gherkin run on {vitest ? formatCalendarDate(vitest.date) : '?'} (commit {vitest?.commit}); Playwright on{' '}
        {e2e ? formatCalendarDate(e2e.date) : '?'}
      </Source>
    </Panel>
  );
}

/**
 * §8.2 Replays a real feature file step by step. The text is read from features/*.feature; the
 * pass marks reflect the recorded run (all scenarios passed), not a live execution in the browser.
 */
export function GherkinReplay() {
  const bdd = latestRun('bdd');
  const [tab, setTab] = useState(0);
  const feature = features[tab]!;
  const lines = [
    ...feature.background.map((s) => ({ kind: 'bg' as const, text: s })),
    ...feature.scenarios.flatMap((sc) => [
      {
        kind: 'sc' as const,
        text: `${sc.outline ? 'Scenario Outline' : 'Scenario'}: ${sc.name}`,
      },
      ...sc.steps.map((s) => ({ kind: 'step' as const, text: s })),
    ]),
  ];
  const outline = feature.scenarios.find((s) => s.examples);
  const [shown, setShown] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: '-15% 0px' });
  const reduce = useReducedMotion();
  const total = lines.length + (outline?.examples?.rows.length ?? 0);

  useEffect(() => {
    if (reduce || !inView || shown >= total) return;
    const t = setTimeout(() => setShown((n) => n + 1), 260);
    return () => clearTimeout(t);
  }, [inView, shown, total, reduce]);
  const visible = reduce ? total : shown;

  return (
    <Panel label="§8.2 Gherkin scenarios · replay of the real feature files" className="mt-6">
      <div ref={ref} role="tablist" aria-label="Feature files" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {features.map((f, i) => (
          <button
            key={f.file}
            role="tab"
            aria-selected={i === tab}
            type="button"
            onClick={() => {
              setTab(i);
              setShown(0);
            }}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1 font-mono text-[11px] transition-colors',
              i === tab ? 'border-paper text-paper' : 'border-line text-faint hover:text-paper',
            )}
          >
            {f.file.replace('.feature', '')}
            <span className="ms-1.5 text-faint">{f.runs}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-line bg-ink p-4 font-mono text-[12px] leading-relaxed" data-testid="gherkin-replay">
        <p className="text-faint">{feature.tags.map((t) => `@${t}`).join(' ')}</p>
        <p className="font-semibold text-paper">Feature: {feature.name}</p>
        <ul className="mt-2">
          {lines.map((l, i) => (
            <li
              key={i}
              className={cn(
                'flex items-start gap-2 transition-opacity duration-200',
                i < visible ? 'opacity-100' : 'opacity-0',
                l.kind === 'sc' ? 'mt-2 font-semibold text-paper' : 'ps-4 text-muted',
                l.kind === 'bg' && 'italic',
              )}
            >
              {l.kind === 'step' || l.kind === 'bg' ? <Check className={cn('mt-[3px] size-3 shrink-0', i < visible ? 'text-teal' : 'text-transparent')} /> : null}
              <span>{l.text}</span>
            </li>
          ))}
        </ul>
        {outline?.examples ? (
          <table className="mt-3 ms-4 text-[11px]">
            <thead>
              <tr className="text-faint">
                {outline.examples.header.map((h) => (
                  <th key={h} className="pe-4 text-start font-medium">
                    {h}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {outline.examples.rows.map((r, i) => {
                const on = lines.length + i < visible;
                return (
                  <tr key={i} className={cn('transition-opacity', on ? 'opacity-100' : 'opacity-0')}>
                    {r.map((c, j) => (
                      <td key={j} className="pe-4 align-top text-muted">
                        {c || '∅'}
                      </td>
                    ))}
                    <td>
                      <Check className="size-3 text-teal" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Source className="mt-0">
          features/{feature.file} · {feature.runs} scenario run
          {feature.runs === 1 ? '' : 's'} · recorded result
          {bdd ? ` ${formatCalendarDate(bdd.date)}` : ''}: {bdd?.bdd.passed}/{bdd?.bdd.scenarios} scenarios, {bdd?.bdd.steps} steps passed
        </Source>
        <button type="button" onClick={() => setShown(0)} className="rounded-full p-1.5 text-faint hover:text-paper" aria-label="Replay the feature">
          <RotateCcw className="size-3.5" />
        </button>
      </div>
    </Panel>
  );
}

/** Coverage as measured, against the documented ≥ 80% target. */
export function Coverage() {
  const run = latestRun('coverage');
  const reduce = useReducedMotion();
  if (!run) return null;
  const c = run.coverage;
  const met = c.statements >= c.target && c.lines >= c.target;
  const rows = [
    ['Statements', c.statements],
    ['Branches', c.branches],
    ['Functions', c.functions],
    ['Lines', c.lines],
  ] as const;
  return (
    <Panel label={`Coverage · ${c.scope} · local run ${formatCalendarDate(run.date)}`}>
      <ul className="flex flex-col gap-3">
        {rows.map(([label, v], i) => (
          <li key={label}>
            <div className="flex items-baseline justify-between text-[13px]">
              <span>{label}</span>
              <span className="tabular-nums">
                <CountUp value={v} decimals={1} />%
              </span>
            </div>
            <div className="relative mt-1 h-2 rounded-full bg-ink-3">
              <motion.div
                className="absolute inset-y-0 start-0 rounded-full bg-paper/80"
                initial={reduce ? false : { width: 0 }}
                whileInView={{ width: `${v}%` }}
                viewport={{ once: true }}
                transition={{ duration: 0.9, ease: EASE, delay: i * 0.08 }}
                style={reduce ? { width: `${v}%` } : undefined}
              />
              <span aria-hidden className="absolute inset-y-[-4px] border-s border-dashed border-rose" style={{ left: `${c.target}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] leading-relaxed text-muted">
        The dashed line is the {c.target}% target from the brief. The measured statement coverage is {c.statements.toFixed(1)}% and line coverage{' '}
        {c.lines.toFixed(1)}%, so the target is <span className="text-paper">{met ? 'met' : 'not met yet'}</span>.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-faint">Coverage from CI:</span>
        <Pending>{PENDING.coverage}</Pending>
      </div>
    </Panel>
  );
}

/** §8.3 The four CI jobs, run on every pull request and every push to main. */
export function CiPipeline() {
  const reduce = useReducedMotion();
  return (
    <Panel label="§8.3 Continuous integration · GitHub Actions">
      <ol className="flex flex-col gap-0">
        {CI_JOBS.map((j, i) => (
          <motion.li
            key={j}
            initial={reduce ? false : { opacity: 0, x: -10 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, ease: EASE, delay: i * 0.15 }}
            className="relative flex gap-3 pb-4 last:pb-0"
          >
            <span className="relative flex flex-col items-center">
              <span className="flex size-6 items-center justify-center rounded-full border border-line bg-ink text-[11px] font-semibold tabular-nums">{i + 1}</span>
              {i < CI_JOBS.length - 1 ? <span className="mt-1 w-px flex-1 dash-y" /> : null}
            </span>
            <span className="pt-0.5 text-[13.5px] leading-snug">{j}</span>
          </motion.li>
        ))}
      </ol>
      <p className="mt-4 border-t border-line pt-4 text-[13px] leading-relaxed text-muted">{CI_NOTE}</p>
      <Source>.github/workflows/ci.yml · Documentation §8.3</Source>
    </Panel>
  );
}
