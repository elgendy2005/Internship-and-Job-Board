'use client';

import { useEffect, useState } from 'react';
import { cn, pad2 } from '@/lib/utils';

export interface RailItem {
  id: string;
  chapter: number;
  title: string;
  sprint: number;
  date: string;
  status: string;
}

/**
 * Sticky timeline: highlights the chapter in view (IntersectionObserver), shows progress and
 * the current sprint, and jumps to any chapter. On small screens it becomes a compact top bar.
 */
export function ChapterRail({ items }: { items: RailItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? '');

  useEffect(() => {
    const sections = items.map((i) => document.getElementById(i.id)).filter((el): el is HTMLElement => !!el);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [items]);

  const index = Math.max(0, items.findIndex((i) => i.id === active));
  const current = items[index];
  const progress = items.length > 1 ? (index / (items.length - 1)) * 100 : 100;

  return (
    <>
      {/* Mobile / tablet: compact sticky bar */}
      <div className="sticky top-14 z-30 -mx-5 border-y border-line bg-ink/90 px-5 py-2.5 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="truncate text-muted">
            <span className="font-mono text-amber">{current ? pad2(current.chapter) : '--'}</span> {current?.title}
          </span>
          <span className="shrink-0 font-mono text-faint">Sprint {current?.sprint ?? '-'}</span>
        </div>
        <div className="mt-2 h-px bg-line">
          <div className="h-px bg-amber transition-[width] duration-500" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* Desktop: vertical rail */}
      <nav aria-label="Chapters" className="sticky top-24 hidden max-h-[calc(100dvh-8rem)] overflow-y-auto lg:block" data-testid="chapter-rail">
        <div className="mb-5 flex items-baseline justify-between pe-4">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-faint">Timeline</span>
          <span className="font-mono text-[11px] text-amber">Sprint {current?.sprint ?? '-'}</span>
        </div>
        <ol className="relative flex flex-col gap-0.5 border-s border-line">
          <span aria-hidden className="absolute -start-px top-0 w-px bg-amber transition-[height] duration-700" style={{ height: `${progress}%` }} />
          {items.map((item, i) => {
            const isActive = item.id === active;
            const passed = i < index;
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  aria-current={isActive ? 'step' : undefined}
                  className={cn('group flex items-start gap-3 py-2 ps-4 pe-2 text-sm transition-colors', isActive ? 'text-paper' : passed ? 'text-muted' : 'text-faint hover:text-muted')}
                >
                  <span className={cn('-ms-[21px] mt-1.5 size-2.5 shrink-0 rounded-full border transition-colors', isActive ? 'border-amber bg-amber' : passed ? 'border-amber/60 bg-ink' : 'border-line bg-ink')} />
                  <span className="min-w-0">
                    <span className="block font-mono text-[11px] text-faint">
                      {pad2(item.chapter)} · S{item.sprint}
                      {item.status === 'planned' || item.status === 'in_progress' ? ' · in progress' : ''}
                    </span>
                    <span className="block leading-snug">{item.title}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
