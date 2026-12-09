'use client';

import { motion } from 'motion/react';
import { useReducedMotion } from './ui';
import type { Act } from '@/story/doc';
import { cn, pad2 } from '@/lib/utils';
import { useActiveAct } from './frame';

/** The tick on the lifeline and the act's meta + label, Lifeline style. Sticky while the act is read. */
function ActMarker({ act, n }: { act: Act; n: number }) {
  const active = useActiveAct() === act.id;
  return (
    <div className="relative ps-8 lg:sticky lg:top-28">
      <span aria-hidden className={cn('absolute start-0 top-[7px] h-px w-[15px] transition-colors duration-300', active ? 'bg-paper' : 'bg-tick')} />
      <span aria-hidden className={cn('absolute start-[5px] top-[5px] size-[5px] rounded-full transition-all duration-300', active ? 'scale-100 bg-paper' : 'scale-0 bg-tick')} />
      <p className="meta">
        {pad2(n)} · {act.meta}
      </p>
      <p className={cn('mt-0.5 text-[15px] leading-5 font-medium transition-colors duration-300', active ? 'text-paper' : 'text-faint')}>{act.label}</p>
    </div>
  );
}

/** One act of the journey: marker in the gutter, heading, lead, then its visual story. */
export function ActSection({
  act,
  n,
  title,
  lead,
  children,
  className,
}: {
  act: Act;
  n: number;
  title: React.ReactNode;
  lead?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <section id={act.id} aria-labelledby={`${act.id}-title`} data-act className={cn('relative grid gap-y-6 py-24 sm:py-32 lg:grid-cols-[176px_minmax(0,1fr)]', className)}>
      <div>
        <ActMarker act={act} n={n} />
      </div>
      <div className="min-w-0 ps-8 lg:ps-0">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-12% 0px' }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <h2 id={`${act.id}-title`} className="max-w-3xl font-display text-3xl leading-[1.08] text-balance sm:text-5xl">
            {title}
          </h2>
          {lead ? <div className="mt-5 max-w-2xl text-[17px] leading-relaxed text-muted text-pretty">{lead}</div> : null}
        </motion.div>
        {children}
      </div>
    </section>
  );
}
