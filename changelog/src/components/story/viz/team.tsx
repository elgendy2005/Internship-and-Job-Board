'use client';

import { AnimatePresence, motion, useInView } from 'motion/react';
import { ArrowRight, Check, GitMerge, MessageSquareQuote, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { checkSafeHttpsUrl, slugify } from '@ijb/shared';
import { CONTRIBUTIONS, LESSONS } from '@/story/doc';
import { featureByFile, MEMBER_NAMES, memberHistory, prByNumber, pullRequests, type Area, type MemberHistory } from '@/story/evidence';
import { cn, formatCalendarDate } from '@/lib/utils';
import { cairoTime, EASE, Initials, Panel, Rise, Source, Verdict, useReducedMotion } from '../ui';

const AREA_LABEL: Record<Area, string> = {
  platform: 'Platform code',
  tests: 'Tests',
  docs: 'Docs',
  devops: 'Docker / CI',
  coursework: 'Weekly labs',
};

/** All merged pull requests on one horizontal Lifeline rail. */
export function PullRequestRail() {
  return (
    <>
      <div className="mt-12 overflow-x-auto pb-2 [mask-image:linear-gradient(to_right,black_88%,transparent)] [scrollbar-width:thin]" data-testid="viz-pr-rail">
        <div className="relative flex w-max min-w-full items-start">
          <motion.div
            aria-hidden
            className="absolute inset-x-0 top-[2.25rem] h-px origin-left dash-x"
            initial={{ scaleX: 0 }}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1.1, ease: EASE }}
          />
          {pullRequests.map((pr, i) => (
            <Rise key={pr.number} delay={0.1 + i * 0.08} className="relative w-[230px] shrink-0 pe-8">
              <p className="meta">{cairoTime(pr.mergedAt)}</p>
              <span aria-hidden className="absolute start-0 top-[2.25rem] h-[10px] w-px -translate-y-1/2 bg-tick" />
              <a href={pr.url} target="_blank" rel="noopener noreferrer" className="mt-8 block text-[14px] leading-5 font-medium hover:underline hover:underline-offset-4">
                #{pr.number} {pr.title}
              </a>
              <p className="mt-1.5 text-[12.5px] text-muted">by {MEMBER_NAMES[pr.author] ?? pr.author}</p>
              <p className="text-[12px] text-faint">
                {pr.reviews.length
                  ? `approved by ${pr.reviews
                      .filter((r) => r.state === 'APPROVED')
                      .map((r) => MEMBER_NAMES[r.reviewer] ?? r.reviewer)
                      .join(', ')}`
                  : 'merged without a review'}
              </p>
            </Rise>
          ))}
        </div>
      </div>
      <Source>content/pull-requests.json (GitHub API, merged pull requests only) · times in Cairo · scroll sideways for more</Source>
    </>
  );
}

/** One member's storytelling moment: what the documentation says, what git shows, and a live visual. */
export function MemberMoment({ slug, role, children }: { slug: string; role: string; children: React.ReactNode }) {
  const h = memberHistory(slug);
  const doc = CONTRIBUTIONS[slug];
  if (!h || !doc) return null;
  return (
    <article className="border-t border-line py-14 first:border-t-0" data-testid={`member-${slug}`}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]">
        <Rise>
          <div className="flex items-center gap-3">
            <Initials name={h.name} className="size-11 text-[13px]" />
            <div>
              <h3 className="text-lg font-semibold tracking-tight">{doc.fullName}</h3>
              <p className="text-[13px] text-faint">{role}</p>
            </div>
          </div>
          <p className="mt-5 text-[15px] leading-relaxed text-muted">{doc.text}.</p>
          <GitSummary h={h} />
        </Rise>
        <div className="min-w-0">{children}</div>
      </div>
    </article>
  );
}

function GitSummary({ h }: { h: MemberHistory }) {
  const areas = (Object.entries(h.byArea) as [Area, number][]).filter(([, n]) => n > 0);
  const total = areas.reduce((n, [, v]) => n + v, 0) || 1;
  const days = Object.keys(h.byDay).sort();
  return (
    <div className="mt-6 rounded-xl border border-line p-4">
      <p className="meta">In the git history</p>
      <p className="mt-1.5 text-[14px]">
        <span className="font-semibold tabular-nums">{h.commits}</span> commit
        {h.commits === 1 ? '' : 's'} on {days.length} day
        {days.length === 1 ? '' : 's'}
        <span className="text-faint"> · {days.map((d) => formatCalendarDate(d, { day: 'numeric', month: 'short' })).join(', ')}</span>
      </p>
      <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-ink-3">
        {areas.map(([a, n], i) => (
          <motion.span
            key={a}
            className={cn('h-full', ['bg-paper', 'bg-muted', 'bg-faint', 'bg-tick', 'bg-line'][i % 5])}
            initial={{ width: 0 }}
            whileInView={{ width: `${(n / total) * 100}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: EASE }}
          />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-faint">
        {areas.map(([a, n], i) => (
          <li key={a} className="flex items-center gap-1.5">
            <span className={cn('size-1.5 rounded-full', ['bg-paper', 'bg-muted', 'bg-faint', 'bg-tick', 'bg-line'][i % 5])} />
            {AREA_LABEL[a]} {n}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-faint">Commits that touch an area, from npm run journey:evidence. Empty commits are not counted.</p>
    </div>
  );
}

// ---- Ahmed ElGendy ------------------------------------------------------------------------

/** Nov 26 coursework as a red → green rhythm read from the commit subjects, then PR #3, then reviews given. */
export function ElGendyMoment() {
  const h = memberHistory('ahmed-elgendy');
  const pr3 = prByNumber(3);
  const reduce = useReducedMotion();
  const commits = (h?.commitList ?? []).filter((c) => c.date === '2026-11-26');
  const kind = (s: string) => (/\(red\)/.test(s) ? 'red' : /\(green\)/.test(s) ? 'green' : /^refactor/i.test(s) ? 'refactor' : /^test/i.test(s) ? 'test' : 'other');
  const reviewsGiven = pullRequests.flatMap((p) => p.reviews.filter((r) => r.reviewer === 'ahmed-elgendy' && r.state === 'APPROVED').map((r) => ({ pr: p, r })));
  return (
    <div className="flex flex-col gap-5">
      <Panel label={`26 Nov 2026 · Sprint 0 skeleton and weekly labs · ${commits.length} commits`}>
        <div className="flex flex-wrap gap-1.5" aria-label="Commits in order, coloured by red / green test-driven steps">
          {commits.map((c, i) => {
            const k = kind(c.subject);
            return (
              <motion.span
                key={c.hash}
                title={`${c.hash} ${c.subject}`}
                initial={reduce ? false : { opacity: 0, scale: 0.3 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.25, delay: i * 0.025 }}
                className={cn(
                  'size-3.5 rounded-[4px]',
                  k === 'red' ? 'bg-rose' : k === 'green' ? 'bg-teal' : k === 'refactor' ? 'border border-paper/60' : k === 'test' ? 'bg-muted' : 'bg-tick',
                )}
              />
            );
          })}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-faint">
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-[3px] bg-rose" /> failing test first (red)
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-[3px] bg-teal" /> code to pass it (green)
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-[3px] border border-paper/60" /> refactor
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-[3px] bg-muted" /> other tests
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-[3px] bg-tick" /> setup, docs
          </li>
        </ul>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          Lab 6 and Week 5 were done test-first: each rule appears as a “(red)” commit with a failing test, then a “(green)” commit that makes it pass. Hover a square to read the
          commit.
        </p>
      </Panel>

      {pr3 ? (
        <Panel label={`PR #3 · ${cairoTime(pr3.mergedAt)}`}>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[
              {
                t: 'The “Docker images build” CI job was red',
                d: 'next build failed with TS5083: every tsconfig extends ../tsconfig.base.json, which the Dockerfiles never copied.',
                bad: true,
              },
              {
                t: 'COPY tsconfig.base.json',
                d: pr3.commits[0]?.subject ?? '',
                bad: false,
              },
              {
                t: `Approved by ${pr3.reviews.map((r) => MEMBER_NAMES[r.reviewer]).join(' and ')}`,
                d: 'then merged; the PR also restored the weekly lab work dropped in the restructure',
                bad: false,
              },
            ].map((s, i) => (
              <Rise as="li" key={s.t} delay={i * 0.12} className={cn('rounded-xl border p-3', s.bad ? 'border-rose/50' : 'border-line')}>
                <p className="flex items-center gap-1.5 text-[13px] font-medium">
                  {s.bad ? <X className="size-3.5 text-rose" /> : <Check className="size-3.5 text-teal" />} {s.t}
                </p>
                <p className="mt-1 text-[12px] leading-snug text-muted">{s.d}</p>
              </Rise>
            ))}
          </ol>
          <Source>
            <a className="underline underline-offset-4 hover:text-paper" href={pr3.url} target="_blank" rel="noopener noreferrer">
              GitHub PR #3
            </a>{' '}
            · Documentation §13.2: “A failing CI job is information, not noise.”
          </Source>
        </Panel>
      ) : null}

      <Panel label="Reviews given">
        <ul className="flex flex-col gap-3">
          {reviewsGiven.map(({ pr, r }) => (
            <Rise as="li" key={pr.number} className="flex gap-3">
              <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-faint" />
              <div>
                <p className="text-[13px]">
                  <span className="font-medium">PR #{pr.number}</span>{' '}
                  <span className="text-faint">
                    by {MEMBER_NAMES[pr.author]} · {cairoTime(r.submittedAt)}
                  </span>
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">“{r.body}”</p>
              </div>
            </Rise>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

// ---- Ahmed Elbarazany ---------------------------------------------------------------------

export function ElbarazanyMoment() {
  const h = memberHistory('ahmed-elbarazany');
  const reduce = useReducedMotion();
  const list = h?.commitList ?? [];
  return (
    <Panel label={`7 Dec 2026 · ${list.length} commits that built the platform`}>
      <ol className="relative flex flex-col gap-1.5 ps-5">
        <span aria-hidden className="absolute start-[5px] inset-y-1 dash-y" />
        {list.map((c, i) => (
          <motion.li
            key={c.hash}
            initial={reduce ? false : { opacity: 0, x: -8 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.35, ease: EASE, delay: i * 0.05 }}
            className="relative"
          >
            <span aria-hidden className="absolute -start-[19px] top-[7px] size-[7px] rounded-full border border-paper bg-ink" />
            <p className="text-[13px] leading-snug">{c.subject}</p>
            <p className="font-mono text-[10.5px] text-faint">
              {c.hash} · {c.files} files · {c.areas.map((a) => AREA_LABEL[a]).join(', ')}
            </p>
          </motion.li>
        ))}
      </ol>
      <p className="mt-4 border-t border-line pt-3 text-[13px] leading-relaxed text-muted">
        The team&apos;s own lesson (§13.2): “{LESSONS[0]}” The later stories went through small pull requests with reviews, shown below.
      </p>
    </Panel>
  );
}

// ---- Abdelaziz Amir -----------------------------------------------------------------------

/** PR #6: the third acceptance criterion of IJB-20, played step by step from the scenario text. */
export function AbdelazizMoment() {
  const scenario = featureByFile('duplicate_application.feature')?.scenarios.find((s) => /different internship/i.test(s.name));
  const pr6 = prByNumber(6);
  const pr3 = prByNumber(3);
  const comment = pr3?.reviews.find((r) => r.reviewer === 'abdelaziz-amir')?.body;
  const devops = (memberHistory('abdelaziz-amir')?.commitList ?? []).filter((c) => c.areas.includes('devops'));
  const steps = scenario?.steps ?? [];
  const [shown, setShown] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: '-20% 0px' });
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || !inView || shown >= steps.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), 650);
    return () => clearTimeout(t);
  }, [inView, shown, steps.length, reduce]);
  const done = reduce ? steps.length : shown;
  const applied = (key: string) => steps.slice(0, done).some((s) => s.includes(key));
  return (
    <div className="flex flex-col gap-5">
      <Panel label={`PR #6 · IJB-20 · ${pr6 ? cairoTime(pr6.mergedAt) : ''}`}>
        <div ref={ref} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <ol className="flex flex-col gap-1.5 font-mono text-[12px]">
            {steps.map((s, i) => (
              <li key={i} className={cn('flex gap-2 transition-colors duration-300', i < done ? 'text-paper' : 'text-faint')}>
                <Check className={cn('mt-[2px] size-3 shrink-0', i < done ? 'text-teal' : 'text-transparent')} />
                <span>{s}</span>
              </li>
            ))}
          </ol>
          <div className="flex gap-2 sm:flex-col">
            {[
              { k: 'already applied', label: 'Internship A' },
              { k: 'applies with', label: 'Internship B' },
            ].map((b) => (
              <div key={b.label} className={cn('min-w-28 rounded-xl border p-3 text-center transition-colors duration-300', applied(b.k) ? 'border-teal/60' : 'border-line')}>
                <p className="text-[12px] font-medium">{b.label}</p>
                <p className="mt-1">{applied(b.k) ? <Verdict ok>APPLIED</Verdict> : <span className="meta">—</span>}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-4 text-[13px] text-muted">
          Review by {pr6?.reviews[0] ? MEMBER_NAMES[pr6.reviews[0].reviewer] : '—'}: “{pr6?.reviews[0]?.body}”
        </p>
        <Source>features/duplicate_application.feature · steps in features/step_definitions/steps.ts</Source>
      </Panel>
      {comment || devops.length ? (
        <Panel label="PR #3 · review and a Dockerfile fix">
          {comment ? (
            <p className="flex gap-2 text-[13.5px] leading-relaxed text-muted">
              <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-faint" />“{comment}”
            </p>
          ) : null}
          {devops.map((c) => (
            <p key={c.hash} className="mt-3 font-mono text-[11.5px] text-faint">
              {c.hash} · {formatCalendarDate(c.date, { day: 'numeric', month: 'short' })} · {c.subject}
            </p>
          ))}
        </Panel>
      ) : null}
    </div>
  );
}

// ---- Mohamed Alaa -------------------------------------------------------------------------

/**
 * PR #5: every CV link from apply_cv_link.feature runs through the real checkSafeHttpsUrl() in your
 * browser; its reason is compared with the exact reason the scenario expects.
 */
export function AlaaMoment() {
  const feature = featureByFile('apply_cv_link.feature');
  const outline = feature?.scenarios.find((s) => s.examples);
  const safe =
    feature?.scenarios
      .find((s) => !s.outline)
      ?.steps.find((s) => s.startsWith('When'))
      ?.match(/"([^"]*)"/)?.[1] ?? 'https://example.com/my-cv.pdf';
  const header = outline?.examples?.header ?? [];
  const col = (name: string) => header.indexOf(name);
  const cases = [
    { name: 'safe https link', link: safe, expected: null as string | null },
    ...(outline?.examples?.rows ?? []).map((r) => ({
      name: r[col('case')] ?? '',
      link: r[col('cv_link')] ?? '',
      expected: r[col('reason')] ?? '',
    })),
  ];
  const [shown, setShown] = useState(0);
  const [mine, setMine] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: '-20% 0px' });
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || !inView || shown >= cases.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), 550);
    return () => clearTimeout(t);
  }, [inView, shown, cases.length, reduce]);
  const revealed = reduce ? cases.length : shown;
  const pr5 = prByNumber(5);
  const myCheck = mine ? checkSafeHttpsUrl(mine) : null;
  return (
    <Panel label={`PR #5 · IJB-19 · ${pr5 ? cairoTime(pr5.mergedAt) : ''} · live check in your browser`}>
      <div ref={ref} className="overflow-x-auto" tabIndex={0} role="region" aria-label="CV links checked by checkSafeHttpsUrl">
        <table className="w-full min-w-[520px] text-[12.5px]">
          <thead>
            <tr className="meta">
              <th className="py-1.5 text-start font-medium">CV link</th>
              <th className="py-1.5 text-start font-medium">checkSafeHttpsUrl()</th>
              <th className="py-1.5 text-end font-medium">Scenario</th>
            </tr>
          </thead>
          <tbody>
            {cases.map((c, i) => {
              const r = checkSafeHttpsUrl(c.link);
              const reason = r.ok ? null : r.reason;
              const match = reason === c.expected;
              const on = i < revealed;
              return (
                <tr key={c.name} className={cn('border-t border-line align-top transition-opacity duration-300', on ? 'opacity-100' : 'opacity-0')}>
                  <td className="py-2 pe-3">
                    <span className="block font-mono text-[11.5px]">{c.link || '∅ (empty)'}</span>
                    <span className="text-[11px] text-faint">{c.name}</span>
                  </td>
                  <td className="py-2 pe-3">{r.ok ? <Verdict ok>Accepted</Verdict> : <span className="text-rose">{reason}</span>}</td>
                  <td className="py-2 text-end text-[11.5px] whitespace-nowrap">
                    {match ? <span className="text-teal">✓ exact match</span> : <span className="text-rose">✗ differs</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <label className="mt-5 block">
        <span className="meta">Try your own link</span>
        <input
          value={mine}
          onChange={(e) => setMine(e.target.value)}
          placeholder="https://…"
          className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 font-mono text-[12.5px] outline-none focus:border-paper/60"
          data-testid="cv-link-try"
        />
      </label>
      <AnimatePresence>
        {myCheck ? (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={cn('mt-2 text-[13px]', myCheck.ok ? 'text-teal' : 'text-rose')}>
            {myCheck.ok ? 'Accepted: this link would create the application.' : myCheck.reason}
          </motion.p>
        ) : null}
      </AnimatePresence>
      <p className="mt-4 text-[13px] text-muted">Review: “{pr5?.reviews[0]?.body}”</p>
      <Source>features/apply_cv_link.feature (from Lab 6 Part D) · shared/src/url-safety.ts</Source>
    </Panel>
  );
}

// ---- Mohamed Amr --------------------------------------------------------------------------

/** PR #7: test first (red), then the fix (green). Both outputs are computed by the real slugify(). */
export function AmrMoment() {
  const pr7 = prByNumber(7);
  const [name, setName] = useState('شركة النيل');
  const before = slugify(name);
  const after = slugify(name, 60, { keepArabic: true });
  const [phase, setPhase] = useState<0 | 1 | 2>(0);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-20% 0px' });
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || !inView) return;
    const a = setTimeout(() => setPhase(1), 700);
    const b = setTimeout(() => setPhase(2), 2200);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [inView, reduce]);
  const [testCommit, fixCommit] = pr7?.commits ?? [];
  const stage = reduce ? 2 : phase;
  return (
    <Panel label={`PR #7 · IJB-6 · test-first`}>
      <div ref={ref} className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
        <div className={cn('rounded-xl border p-4 transition-colors duration-500', stage >= 1 ? 'border-rose/60' : 'border-line')}>
          <p className="meta">{testCommit ? `${testCommit.hash} · ${cairoTime(testCommit.date)}` : ''}</p>
          <p className="mt-1 text-[13px] font-medium">{testCommit?.subject}</p>
          <p className="mt-3 font-mono text-[11.5px] text-faint">slugify(name)</p>
          <p className="font-mono text-lg" dir="auto">
            “{before}”
          </p>
          {stage >= 1 ? (
            <Verdict ok={false} className="mt-2">
              expected “{after}”
            </Verdict>
          ) : null}
        </div>
        <ArrowRight className="mx-auto hidden size-4 self-center text-faint sm:block" />
        <div className={cn('rounded-xl border p-4 transition-all duration-500', stage >= 2 ? 'border-teal/60 opacity-100' : 'border-line opacity-40')}>
          <p className="meta">{fixCommit ? `${fixCommit.hash} · ${cairoTime(fixCommit.date)}` : ''}</p>
          <p className="mt-1 text-[13px] font-medium">{fixCommit?.subject}</p>
          <p className="mt-3 font-mono text-[11.5px] text-faint">slugify(name, 60, &#123; keepArabic: true &#125;)</p>
          <p className="font-mono text-lg" dir="auto">
            “{after}”
          </p>
          {stage >= 2 ? (
            <Verdict ok className="mt-2">
              test passes
            </Verdict>
          ) : null}
        </div>
      </div>
      <label className="mt-5 block">
        <span className="meta">Type a company name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          dir="auto"
          className="mt-1.5 w-full rounded-lg border border-line bg-ink px-3 py-2 text-[14px] outline-none focus:border-paper/60"
          data-testid="slug-try"
        />
      </label>
      <p className="mt-4 flex items-start gap-2 text-[13px] text-muted">
        <GitMerge className="mt-0.5 size-4 shrink-0 text-faint" />
        <span>
          Approved by {pr7?.reviews[0] ? MEMBER_NAMES[pr7.reviews[0].reviewer] : '—'} and merged {pr7 ? cairoTime(pr7.mergedAt) : ''}: “{pr7?.reviews[0]?.body}”
        </span>
      </p>
      <Source>tests/unit/slug.test.ts · shared/src/slug.ts</Source>
    </Panel>
  );
}
