'use client';

import { motion, useMotionValueEvent, useScroll, useTransform } from 'motion/react';
import { Check, GitBranch, GitMerge, GitPullRequest } from 'lucide-react';
import { useRef, useState } from 'react';
import { BRANCHING, CEREMONIES, DOD, JIRA_NOTE, ROLES, ROLES_NOTE, SPRINTS, SPRINTS_NOTE } from '@/story/doc';
import { MEMBER_NAMES, prByNumber } from '@/story/evidence';
import { cn } from '@/lib/utils';
import { cairoTime, EASE, Panel, Pending, Rise, Source, useReducedMotion } from '../ui';

/**
 * §5.3–5.4 The Sprint loop. While the reader scrolls through this block, the orbit dot travels the
 * four ceremonies once per Sprint and the centre shows that Sprint's goal and stories. The block is
 * sticky only inside its own height; page scrolling is never taken over.
 */
export function SprintLoop() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 15%', 'end 85%'],
  });
  const [sprint, setSprint] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (p) => setSprint(Math.min(SPRINTS.length - 1, Math.max(0, Math.floor(p * SPRINTS.length)))));
  const angle = useTransform(scrollYProgress, [0, 1], [0, 360 * SPRINTS.length]);
  const s = SPRINTS[sprint]!;

  return (
    <div ref={ref} className={cn('relative mt-10', reduce ? '' : 'h-[230vh]')} data-testid="viz-sprints">
      <div className={cn(reduce ? '' : 'sticky top-28')}>
        <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="relative mx-auto aspect-square w-full max-w-[400px]">
            <svg viewBox="0 0 200 200" className="absolute inset-0 size-full" aria-hidden>
              <circle cx="100" cy="100" r="80" fill="none" stroke="var(--dash)" strokeDasharray="3 4" />
            </svg>
            <motion.div className="absolute inset-0" style={{ rotate: reduce ? 0 : angle }}>
              <span className="absolute start-1/2 top-[10%] size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-paper shadow-[0_0_0_6px_var(--glow)]" />
            </motion.div>
            {CEREMONIES.map((c, i) => {
              const pos = [
                'start-1/2 top-0 -translate-x-1/2',
                'end-0 top-1/2 -translate-y-1/2 translate-x-[10%]',
                'start-1/2 bottom-0 -translate-x-1/2',
                'start-0 top-1/2 -translate-y-1/2 -translate-x-[10%]',
              ][i];
              return (
                <span key={c.name} className={cn('absolute rounded-full border border-line bg-ink px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap', pos)}>
                  {c.name}
                </span>
              );
            })}
            <div className="absolute inset-[24%] flex flex-col items-center justify-center text-center">
              <p className="meta">Sprint</p>
              <motion.p
                key={s.n}
                initial={reduce ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: EASE }}
                className="font-display text-5xl"
              >
                {s.n}
              </motion.p>
              <p className="mt-2 text-[12px] text-faint">{s.dates}</p>
            </div>
          </div>

          <div>
            <ol className="flex flex-col gap-1">
              {SPRINTS.map((x) => (
                <li key={x.n} className={cn('rounded-xl border p-4 transition-all duration-300', x.n === sprint ? 'border-paper/50 bg-ink-2' : 'border-transparent text-faint')}>
                  <p className="meta">
                    Sprint {x.n} · {x.dates}
                  </p>
                  <p className="mt-1 text-[14px] leading-snug">{x.goal}</p>
                  {x.stories.length ? (
                    <p className="mt-2 flex flex-wrap gap-1">
                      {x.stories.map((id) => (
                        <span key={id} className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-muted">
                          {id}
                        </span>
                      ))}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SprintNotes() {
  return (
    <div className="mt-12 grid gap-6 lg:grid-cols-2">
      <Panel label="Roles · §5.1">
        <p className="text-[13.5px] leading-relaxed text-muted">{ROLES_NOTE}</p>
        <table className="mt-4 w-full text-[13px]">
          <thead>
            <tr className="meta">
              <th className="py-1.5 text-start font-medium">Role</th>
              <th className="py-1.5 text-start font-medium">Sprints 0–2</th>
              <th className="py-1.5 text-start font-medium">Sprints 3–4</th>
            </tr>
          </thead>
          <tbody>
            {ROLES.map((r) => (
              <tr key={r.role} className="border-t border-line align-top">
                <td className="py-2 font-medium">{r.role}</td>
                <td className="py-2">{r.early ?? <Pending>pending</Pending>}</td>
                <td className="py-2">{r.late ?? <Pending>pending</Pending>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Source>Documentation §5.1 · content/team.json</Source>
      </Panel>
      <Panel label="Ceremonies · §5.4">
        <ul className="flex flex-col gap-3">
          {CEREMONIES.map((c, i) => (
            <Rise as="li" key={c.name} delay={i * 0.06}>
              <p className="text-[14px] font-medium">{c.name}</p>
              <p className="mt-0.5 text-[13.5px] leading-relaxed text-muted">{c.text}</p>
            </Rise>
          ))}
        </ul>
        <p className="mt-5 border-t border-line pt-4 text-[13px] leading-relaxed text-faint">{SPRINTS_NOTE}</p>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          <span className="text-paper">How we used Jira.</span> {JIRA_NOTE}
        </p>
      </Panel>
    </div>
  );
}

// ---- §5.5 Definition of Done + §5.6 branching, shown on a real pull request -----------------

/**
 * PR #5 drawn as a git graph: branch → two commits → pull request → approving review → merge
 * commit on main. Every hash, time and comment comes from the GitHub API record.
 */
export function PullRequestFlow({ number = 5 }: { number?: number }) {
  const pr = prByNumber(number);
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 80%', 'end 55%'],
  });
  const [scrolled, setScrolled] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (p) => setScrolled(Math.round(p * 6)));
  const step = reduce ? 6 : scrolled;
  if (!pr) return null;
  const review = pr.reviews.find((r) => r.state === 'APPROVED');
  const c = pr.commits;

  const events = [
    {
      icon: GitBranch,
      title: `Branch ${pr.branch}`,
      meta: 'named after the Jira key',
    },
    {
      icon: Dot,
      title: c[0]?.subject ?? '',
      meta: `${c[0]?.hash} · ${c[0] ? cairoTime(c[0].date) : ''}`,
    },
    {
      icon: Dot,
      title: c[1]?.subject ?? '',
      meta: `${c[1]?.hash} · ${c[1] ? cairoTime(c[1].date) : ''}`,
    },
    {
      icon: GitPullRequest,
      title: `Pull request #${pr.number}: ${pr.title}`,
      meta: `opened by ${MEMBER_NAMES[pr.author] ?? pr.author}`,
    },
    {
      icon: Check,
      title: review ? `Approved by ${MEMBER_NAMES[review.reviewer] ?? review.reviewer}` : 'Review',
      meta: review ? `${cairoTime(review.submittedAt)} · “${review.body}”` : '',
    },
    {
      icon: GitMerge,
      title: 'Merged into main with a merge commit',
      meta: cairoTime(pr.mergedAt),
    },
  ];

  return (
    <div ref={ref} className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]" data-testid="viz-pr-flow">
      <Panel label={`A real story through the gate · PR #${pr.number}`}>
        <svg viewBox="0 0 520 130" className="w-full" aria-hidden>
          <line x1="10" y1="30" x2="510" y2="30" stroke="var(--tick)" strokeWidth="2" />
          <text x="10" y="18" fontSize="11" fill="var(--faint)">
            main
          </text>
          <motion.path
            d="M70 30 C 110 30, 110 95, 150 95 L 380 95 C 420 95, 420 30, 460 30"
            fill="none"
            stroke="var(--paper)"
            strokeWidth="2"
            initial={false}
            animate={{
              pathLength: step >= 1 ? (step >= 6 ? 1 : 0.15 + step * 0.13) : 0,
            }}
            transition={{ duration: 0.6, ease: EASE }}
          />
          {[
            { x: 210, s: 2 },
            { x: 300, s: 3 },
          ].map((n) => (
            <motion.circle
              key={n.x}
              cx={n.x}
              cy={95}
              r={7}
              fill="var(--ink)"
              stroke="var(--paper)"
              strokeWidth="2"
              initial={false}
              animate={{
                opacity: step >= n.s ? 1 : 0,
                scale: step >= n.s ? 1 : 0.4,
              }}
            />
          ))}
          <motion.g initial={false} animate={{ opacity: step >= 5 ? 1 : 0 }}>
            <rect x="330" y="104" width="62" height="20" rx="10" fill="var(--ink)" stroke="var(--teal)" />
            <text x="361" y="118" fontSize="10.5" textAnchor="middle" fill="var(--teal)" fontWeight="600">
              approved
            </text>
          </motion.g>
          <circle cx="70" cy="30" r="6" fill="var(--tick)" />
          <motion.circle cx="460" cy="30" r="8" fill="var(--paper)" initial={false} animate={{ opacity: step >= 6 ? 1 : 0.15 }} />
        </svg>
        <ol className="mt-4 flex flex-col gap-2">
          {events.map((e, i) => {
            const Icon = e.icon;
            const on = step >= i + 1 || (i === 0 && step >= 1);
            return (
              <li key={i} className={cn('flex gap-3 transition-colors duration-300', on ? 'text-paper' : 'text-faint')}>
                <Icon className="mt-0.5 size-4 shrink-0 text-faint" />
                <div className="min-w-0">
                  <p className="text-[13.5px] leading-snug">{e.title}</p>
                  <p className="text-[12px] leading-snug text-faint">{e.meta}</p>
                </div>
              </li>
            );
          })}
        </ol>
        <Source>
          <a className="underline underline-offset-4 hover:text-paper" href={pr.url} target="_blank" rel="noopener noreferrer">
            GitHub PR #{pr.number}
          </a>{' '}
          · times in Cairo
        </Source>
      </Panel>

      <Panel label="Definition of Done · §5.5">
        <ul className="flex flex-col gap-2">
          {DOD.map((d, i) => {
            const evidence =
              i === 2 ? `PR #${pr.number} adds features/apply_cv_link.feature` : i === 4 && review ? `PR #${pr.number}: approved by ${MEMBER_NAMES[review.reviewer]}` : null;
            return (
              <Rise as="li" key={d} delay={i * 0.04} className="flex gap-2.5 text-[13.5px] leading-snug">
                <span className={cn('mt-[3px] flex size-4 shrink-0 items-center justify-center rounded border', evidence ? 'border-teal bg-teal/15 text-teal' : 'border-line')}>
                  {evidence ? <Check className="size-3" /> : null}
                </span>
                <span>
                  {d}
                  {evidence ? <span className="mt-0.5 block text-[12px] text-teal">Evidence: {evidence}</span> : null}
                </span>
              </Rise>
            );
          })}
        </ul>
        <p className="mt-5 border-t border-line pt-4 text-[13px] leading-relaxed text-muted">{BRANCHING}</p>
        <Source>docs/project/definition-of-done.md · the PR template repeats this checklist. Ticks mark only what PR #{pr.number} itself shows.</Source>
      </Panel>
    </div>
  );
}

function Dot({ className }: { className?: string }) {
  return (
    <span className={cn('inline-block size-4 p-[5px]', className)}>
      <span className="block size-full rounded-full bg-current" />
    </span>
  );
}
