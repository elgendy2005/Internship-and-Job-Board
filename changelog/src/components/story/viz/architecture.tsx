'use client';

import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'motion/react';
import { useRef, useState } from 'react';
import { FRONTEND_NOTE, LAYERS, LAYERS_NOTE, PROJECTS } from '@/story/doc';
import { cn } from '@/lib/utils';
import { EASE, Panel, Rise, Source, useReducedMotion } from '../ui';

type BoxId = 'browser' | 'web' | 'modules' | 'http' | 'domain' | 'database' | 'mongo' | 'changelog' | 'shared' | 'storage';

/** The path of one real request, POST /api/applications, layer by layer (§6, §6.1, §7). */
const STEPS: {
  box: BoxId;
  title: string;
  where: string;
  text: string;
  code?: string;
}[] = [
  {
    box: 'browser',
    title: 'A student presses “Apply”',
    where: 'browser',
    text: 'The form in the web app submits the CV link. Validation messages come back from the server, so the browser is never trusted.',
  },
  {
    box: 'web',
    title: 'web/ forwards /api/* on its own origin',
    where: 'web/ · Next.js 16',
    text: FRONTEND_NOTE,
  },
  {
    box: 'modules',
    title: 'HTTP layer',
    where: LAYERS[0].where,
    text: `${LAYERS[0].role}. ApplicationsController.apply() calls applyToInternship().`,
    code: 'POST /api/applications  →  applyToInternship(ctx, body)',
  },
  {
    box: 'http',
    title: 'Cross-cutting guards',
    where: LAYERS[1].where,
    text: `${LAYERS[1].role}. Only a signed-in STUDENT with the CSRF header from an allowed origin gets through.`,
    code: 'SessionGuard → CsrfGuard → RolesGuard("STUDENT")',
  },
  {
    box: 'domain',
    title: 'Domain: the security boundary',
    where: `${LAYERS[2].where}/applications.ts`,
    text: `${LAYERS[2].role}. applyToInternship() rate-limits the student, validates the input with the shared schema (including the safe CV link), and only accepts an APPROVED posting whose deadline is still open.`,
    code: "consumeRateLimit('apply') → parseInput(applySchema) → status: 'APPROVED' → isApplicationWindowOpen()",
  },
  {
    box: 'database',
    title: 'Data: the unique index has the last word',
    where: LAYERS[3].where,
    text: `${LAYERS[3].role}. The unique (student, internship) index turns even a concurrent duplicate into a clear 409.`,
  },
  {
    box: 'browser',
    title: 'One response shape for every error',
    where: 'api/src/http · ApiExceptionFilter',
    text: LAYERS_NOTE,
    code: '201 → { status: "APPLIED", … }\n409 → { "error": { "code": "CONFLICT", "message": "You have already applied to this internship." } }',
  },
];

const BOXES: {
  id: BoxId;
  label: string;
  sub: string;
  x: number;
  y: number;
  w: number;
  h: number;
  group?: 'api';
}[] = [
  {
    id: 'browser',
    label: 'Browser',
    sub: 'student, recruiter, office, owner',
    x: 20,
    y: 20,
    w: 200,
    h: 52,
  },
  {
    id: 'web',
    label: 'web/',
    sub: 'Next.js 16 · :3000',
    x: 20,
    y: 110,
    w: 200,
    h: 52,
  },
  {
    id: 'changelog',
    label: 'changelog/',
    sub: 'Next.js 16 · :3001',
    x: 250,
    y: 110,
    w: 170,
    h: 52,
  },
  {
    id: 'modules',
    label: 'HTTP',
    sub: 'api/src/modules',
    x: 40,
    y: 220,
    w: 360,
    h: 40,
    group: 'api',
  },
  {
    id: 'http',
    label: 'Cross-cutting',
    sub: 'api/src/http · guards',
    x: 40,
    y: 268,
    w: 360,
    h: 40,
    group: 'api',
  },
  {
    id: 'domain',
    label: 'Domain',
    sub: 'api/src/domain · rules + audit',
    x: 40,
    y: 316,
    w: 360,
    h: 40,
    group: 'api',
  },
  {
    id: 'database',
    label: 'Data',
    sub: 'api/src/database',
    x: 40,
    y: 364,
    w: 174,
    h: 40,
    group: 'api',
  },
  {
    id: 'storage',
    label: 'Storage',
    sub: 'api/src/storage',
    x: 226,
    y: 364,
    w: 174,
    h: 40,
    group: 'api',
  },
  {
    id: 'mongo',
    label: 'MongoDB',
    sub: 'Atlas / local',
    x: 40,
    y: 446,
    w: 174,
    h: 46,
  },
  {
    id: 'shared',
    label: 'shared/',
    sub: 'contracts for all three',
    x: 440,
    y: 220,
    w: 160,
    h: 184,
  },
];

const CENTER = (id: BoxId) => {
  const b = BOXES.find((x) => x.id === id)!;
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
};

export function RequestPath() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 15%', 'end 85%'],
  });
  const [step, setStep] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (p) => setStep(Math.min(STEPS.length - 1, Math.max(0, Math.floor(p * STEPS.length)))));
  const s = STEPS[step]!;
  const target = step === STEPS.length - 1 ? CENTER('browser') : CENTER(s.box === 'database' ? 'mongo' : s.box);
  const packetPos = step === 5 ? CENTER('database') : target;

  return (
    <div ref={ref} className={cn('relative mt-10', reduce ? '' : 'h-[260vh]')} data-testid="viz-architecture">
      <div className={cn(reduce ? '' : 'sticky top-24')}>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <svg viewBox="0 0 610 510" className="w-full" role="img" aria-label="Architecture: browser, two Next.js frontends, the NestJS API layers, MongoDB and the shared package">
            <rect x="28" y="200" width="382" height="216" rx="16" fill="none" stroke="var(--line)" />
            <text x="40" y="194" fontSize="11" fill="var(--faint)" fontWeight={500}>
              api/ · NestJS 12 · :4000 (the only process that talks to the database)
            </text>
            {/* connectors */}
            <path d="M120 72 V110" stroke="var(--dash)" strokeDasharray="4 4" />
            <path d="M120 162 V220" stroke="var(--dash)" strokeDasharray="4 4" />
            <path d="M335 162 V200" stroke="var(--dash)" strokeDasharray="4 4" />
            <path d="M127 404 V446" stroke="var(--dash)" strokeDasharray="4 4" />
            <path d="M410 312 H440" stroke="var(--dash)" strokeDasharray="4 4" />
            <path d="M220 136 C 300 60, 470 80, 515 220" fill="none" stroke="var(--dash)" strokeDasharray="2 5" />
            {BOXES.map((b) => {
              const on = b.id === s.box || (step === 5 && b.id === 'mongo') || (step === STEPS.length - 1 && b.id === 'browser');
              return (
                <g key={b.id}>
                  <rect
                    x={b.x}
                    y={b.y}
                    width={b.w}
                    height={b.h}
                    rx={b.group ? 10 : 12}
                    fill={on ? 'var(--ink-3)' : 'var(--ink)'}
                    stroke={on ? 'var(--paper)' : 'var(--line)'}
                    strokeWidth={on ? 1.5 : 1}
                    style={{ transition: 'all .3s' }}
                  />
                  <text x={b.x + 12} y={b.y + (b.h > 44 ? 22 : 17)} fontSize="12.5" fontWeight={600} fill="var(--paper)">
                    {b.label}
                  </text>
                  <text x={b.x + 12} y={b.y + (b.h > 44 ? 38 : 31)} fontSize="10.5" fill="var(--faint)">
                    {b.sub}
                  </text>
                </g>
              );
            })}
            {['Zod schemas', 'enums', 'pure rules', 'API types'].map((t, i) => (
              <text key={t} x={452} y={290 + i * 22} fontSize="11" fill="var(--muted)">
                · {t}
              </text>
            ))}
            <motion.g initial={false} animate={{ x: packetPos.x, y: packetPos.y }} transition={reduce ? { duration: 0 } : { duration: 0.7, ease: EASE }}>
              <circle r="16" fill="var(--glow)" />
              <circle r="6" fill={step === STEPS.length - 1 ? 'var(--teal)' : 'var(--paper)'} />
            </motion.g>
          </svg>

          <div className="lg:pt-6">
            <p className="meta">
              Step {step + 1} / {STEPS.length} · POST /api/applications
            </p>
            <div className="mt-2 min-h-[260px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={step}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.3, ease: EASE }}
                >
                  <h3 className="font-display text-2xl leading-tight">{s.title}</h3>
                  <p className="mt-1 font-mono text-[11.5px] text-faint">{s.where}</p>
                  <p className="mt-4 text-[15px] leading-relaxed text-muted">{s.text}</p>
                  {s.code ? (
                    <pre className="mt-4 overflow-x-auto rounded-xl border border-line bg-ink-2 p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-paper/90">
                      {s.code}
                    </pre>
                  ) : null}
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="mt-4 flex gap-1" aria-hidden>
              {STEPS.map((_, i) => (
                <span key={i} className={cn('h-0.5 flex-1 rounded-full transition-colors', i <= step ? 'bg-paper' : 'bg-line')} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Projects() {
  return (
    <div className="mt-14">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PROJECTS.map((p, i) => (
          <Rise as="li" key={p.dir} delay={i * 0.06} className="rounded-2xl border border-line p-5">
            <p className="font-mono text-[13px] font-semibold">{p.dir}</p>
            <p className="meta mt-1">{p.tech}</p>
            <p className="mt-3 text-[13.5px] leading-relaxed text-muted">{p.role}</p>
          </Rise>
        ))}
      </ul>
      <Panel className="mt-6" label="Why the split matters">
        <p className="text-[14px] leading-relaxed text-muted">
          {LAYERS_NOTE.split('.')[0]}. Both frontends are API clients only: an ESLint rule fails the build if they import database or server code.
        </p>
        <Source>Documentation §6, §6.1 · docs/architecture.md</Source>
      </Panel>
    </div>
  );
}
