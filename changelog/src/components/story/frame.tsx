'use client';

import { motion, MotionConfig, useScroll, useSpring } from 'motion/react';
import { useReducedMotion } from './ui';
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Act } from '@/story/doc';
import { cn, pad2 } from '@/lib/utils';
import { Guide } from './guide';

const ActiveAct = createContext<string>('');
export const useActiveAct = () => useContext(ActiveAct);

/**
 * The continuous journey: a dashed vertical lifeline runs down the left gutter and fills as the
 * reader scrolls. A slim index on the right (top bar on small screens) shows where you are and
 * jumps to any act. Scrolling stays completely native: nothing is pinned, timed or hijacked.
 */
export function StoryFrame({ acts, children }: { acts: Act[]; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(acts[0]?.id ?? '');
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 40%', 'end 60%'],
  });
  const fill = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 30,
    mass: 0.3,
  });

  useEffect(() => {
    const els = acts.map((a) => document.getElementById(a.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [acts]);

  const index = Math.max(
    0,
    acts.findIndex((a) => a.id === active),
  );

  return (
    <MotionConfig reducedMotion="user">
      <ActiveAct.Provider value={active}>
        <MobileBar acts={acts} index={index} />
        <div ref={ref} className="wrap relative" data-testid="story">
          {/* The lifeline: dashed hairline + a solid line that follows the reader (x = wrap padding + 7px). */}
          <div aria-hidden className="pointer-events-none absolute inset-y-0 start-[27px] w-px sm:start-[39px]">
            <div className="lifeline-rail-intro absolute inset-0 dash-y" />
            <motion.div className="absolute inset-x-0 top-0 h-full origin-top bg-paper/70" style={{ scaleY: reduce ? scrollYProgress : fill }} />
          </div>
          {children}
        </div>
        <ActIndex acts={acts} index={index} />
        <Guide acts={acts} active={active} />
      </ActiveAct.Provider>
    </MotionConfig>
  );
}

/** Desktop: a slim fixed index on the right edge — ticks for every act, the current one labelled. */
function ActIndex({ acts, index }: { acts: Act[]; index: number }) {
  return (
    <nav aria-label="Story progress" className="fixed end-4 top-1/2 z-30 hidden -translate-y-1/2 xl:block" data-testid="story-index">
      <ol className="flex flex-col items-end gap-[7px]">
        {acts.map((a, i) => {
          const isActive = i === index;
          return (
            <li key={a.id}>
              <a href={`#${a.id}`} aria-current={isActive ? 'step' : undefined} className="group flex items-center gap-3" aria-label={`${pad2(i + 1)} ${a.label}`}>
                <span
                  className={cn(
                    'meta whitespace-nowrap transition-all duration-300',
                    isActive ? 'translate-x-0 text-paper opacity-100' : 'pointer-events-none translate-x-1 opacity-0 group-hover:translate-x-0 group-hover:opacity-100',
                  )}
                >
                  {pad2(i + 1)} · {a.label}
                </span>
                <span className={cn('h-px transition-all duration-300', isActive ? 'w-6 bg-paper' : i < index ? 'w-3 bg-muted' : 'w-3 bg-tick group-hover:bg-muted')} />
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Small screens: the current act and a progress hairline under the header. */
function MobileBar({ acts, index }: { acts: Act[]; index: number }) {
  const act = acts[index];
  const pct = useMemo(() => (acts.length > 1 ? (index / (acts.length - 1)) * 100 : 100), [acts.length, index]);
  return (
    <div className="sticky top-14 z-30 border-b border-line/70 bg-ink/85 backdrop-blur-md xl:hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-2 text-xs sm:px-8">
        <span className="truncate">
          <span className="meta me-2">{pad2(index + 1)}</span>
          {act?.label}
        </span>
        <span className="meta shrink-0">
          {index + 1} / {acts.length}
        </span>
      </div>
      <div className="h-px bg-line">
        <div className="h-px bg-paper transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
