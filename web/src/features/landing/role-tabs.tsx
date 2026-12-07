'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Building2, CheckCircle2, GraduationCap, ShieldCheck, UserRound } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

const ROLES = [
  {
    key: 'student',
    label: 'Students',
    icon: UserRound,
    title: 'Find, apply once, follow every step',
    steps: ['Sign in with Google', 'Search approved internships by skill, location or type', 'Apply with a link to your CV', 'Track Applied → Shortlisted → Interview → Offer'],
  },
  {
    key: 'recruiter',
    label: 'Recruiters',
    icon: Building2,
    title: 'Publish postings and manage applicants',
    steps: ['Sign in with the email the Owner authorized for your company', 'Create a posting with skills and a firm deadline', 'Get it reviewed by a Career Office', 'Move applicants through a rule-checked workflow'],
  },
  {
    key: 'career',
    label: 'Career Office',
    icon: GraduationCap,
    title: 'Approve what students will see',
    steps: ['Get a queue of postings addressed to your office', 'Read the full posting before deciding', 'Approve, or reject with a reason the recruiter sees', 'Keep a complete review history'],
  },
  {
    key: 'owner',
    label: 'Owner',
    icon: ShieldCheck,
    title: 'Run the platform with full visibility',
    steps: ['Register companies and authorize recruiter emails', 'Create career offices and assign administrators', 'See live KPIs and every sensitive action in the audit log', 'Curate the development journey'],
  },
] as const;

export function RoleTabs() {
  const [active, setActive] = useState<(typeof ROLES)[number]['key']>('student');
  const reduce = useReducedMotion();
  const role = ROLES.find((r) => r.key === active)!;
  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <div role="tablist" aria-label="Roles" className="flex gap-2 overflow-x-auto lg:flex-col">
        {ROLES.map((r) => (
          <button
            key={r.key}
            type="button"
            role="tab"
            aria-selected={active === r.key}
            onClick={() => setActive(r.key)}
            className={cn(
              'flex shrink-0 items-center gap-3 rounded-xl border px-4 py-3 text-start text-sm font-medium transition-all',
              active === r.key ? 'border-primary/30 bg-card shadow-soft ring-1 ring-primary/15' : 'border-transparent text-muted-foreground hover:bg-card/60 hover:text-foreground',
            )}
          >
            <span className={cn('flex size-8 items-center justify-center rounded-lg', active === r.key ? 'bg-brand text-white' : 'bg-secondary')}>
              <r.icon className="size-4" />
            </span>
            {r.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="relative min-h-72 overflow-hidden rounded-2xl border bg-card p-6 shadow-soft sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -end-24 -top-24 size-72 rounded-full bg-glow blur-3xl" />
        <AnimatePresence mode="wait">
          <motion.div
            key={role.key}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="relative"
          >
            <h3 className="text-xl font-semibold tracking-tight">{role.title}</h3>
            <ol className="mt-6 grid gap-3 sm:grid-cols-2">
              {role.steps.map((s, i) => (
                <li key={s} className="flex gap-3 rounded-xl border bg-background/60 p-4">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground tabular">{i + 1}</span>
                  <span className="text-sm leading-relaxed">{s}</span>
                </li>
              ))}
            </ol>
            <p className="mt-6 inline-flex items-center gap-2 text-xs text-muted-foreground">
              <CheckCircle2 className="size-3.5 text-status-approved" /> Roles come from server-side rules. Nobody can choose a privileged role for themselves.
            </p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
