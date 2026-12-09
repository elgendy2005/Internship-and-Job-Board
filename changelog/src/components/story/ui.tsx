'use client';

import { animate, motion, useInView } from 'motion/react';
import { Check, Clock3, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cn } from '@/lib/utils';

export const EASE = [0.22, 1, 0.36, 1] as const;

const REDUCED = '(prefers-reduced-motion: reduce)';
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
/**
 * prefers-reduced-motion, safe for hydration: false on the server and while hydrating, then the
 * real value. (Motion's own hook reads the media query on the first client render, so the server
 * and client markup would differ for reduced-motion users.)
 */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/** Fade-and-rise when scrolled into view (static for reduced motion). */
export function Rise({ children, delay = 0, className, as = 'div' }: { children: React.ReactNode; delay?: number; className?: string; as?: 'div' | 'li' }) {
  const reduce = useReducedMotion();
  const C = as === 'li' ? motion.li : motion.div;
  return (
    <C
      className={className}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-8% 0px' }}
      transition={{ duration: 0.6, ease: EASE, delay }}
    >
      {children}
    </C>
  );
}

/** Counts up to `value` the first time it is seen. Renders the final value without JS motion. */
export function CountUp({ value, decimals = 0, className }: { value: number; decimals?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-10% 0px' });
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!inView || reduce) return;
    const controls = animate(0, value, {
      duration: 1.1,
      ease: EASE,
      onUpdate: (v) => setShown(v),
    });
    return () => controls.stop();
  }, [inView, reduce, value]);
  return (
    <span ref={ref} className={cn('tabular-nums', className)}>
      {shown.toFixed(decimals)}
    </span>
  );
}

/** "Pending" badge for anything the documentation still marks as to complete. */
export function Pending({ children = 'Pending in the documentation', className }: { children?: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full border border-dashed border-tick px-2 py-0.5 text-[11px] font-medium text-faint', className)}>
      <Clock3 className="size-3" /> {children}
    </span>
  );
}

/** Where a block comes from: documentation section, file, PR or test run. */
export function Source({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn('meta mt-4', className)}>Source: {children}</p>;
}

export function Verdict({ ok, children, className }: { ok: boolean; children?: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', ok ? 'bg-teal/12 text-teal' : 'bg-rose/12 text-rose', className)}>
      {ok ? <Check className="size-3" /> : <X className="size-3" />}
      {children ?? (ok ? 'Accepted' : 'Refused')}
    </span>
  );
}

/** A quiet bordered surface used by every visual. */
export function Panel({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <div className={cn('relative rounded-2xl border border-line bg-ink-2/60 p-5 sm:p-6', className)}>
      {label ? <p className="meta mb-4">{label}</p> : null}
      {children}
    </div>
  );
}

export function Initials({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
  return (
    <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-ink text-[12px] font-semibold tracking-tight', className)}>
      {initials}
    </span>
  );
}

/** Formats an ISO timestamp in the platform time zone (Africa/Cairo), e.g. "9 Dec, 14:05". */
export function cairoTime(iso: string, withDay = true) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const time = `${get('hour')}:${get('minute')}`;
  return withDay ? `${get('day')} ${get('month')}, ${time}` : time;
}
