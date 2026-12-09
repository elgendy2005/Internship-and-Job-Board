'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useReducedMotion } from './ui';
import { X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Act } from '@/story/doc';
import { pad2 } from '@/lib/utils';

const STORAGE_KEY = 'ijb-journey-guide';
const SHOW_FOR_MS = 9000;
const PREF_EVENT = 'ijb-journey-guide';

const noopSubscribe = () => () => {};
function subscribePref(cb: () => void) {
  window.addEventListener('storage', cb);
  window.addEventListener(PREF_EVENT, cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener(PREF_EVENT, cb);
  };
}
const readPref = () => localStorage.getItem(STORAGE_KEY) !== 'off';
function writePref(on: boolean) {
  localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  window.dispatchEvent(new Event(PREF_EVENT));
}

/**
 * A small, optional guide that supports the presenter: when a new act comes into view it offers
 * one short hint (what to look at, what to try), then tucks itself away. It never blocks the
 * story, never scrolls the page, and can be switched off (× or the "G" key); the choice is kept.
 */
export function Guide({ acts, active }: { acts: Act[]; active: string }) {
  const reduce = useReducedMotion();
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const enabled = useSyncExternalStore(subscribePref, readPref, () => true);
  /** The act whose hint was dismissed or timed out; a new act re-opens the guide. */
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const hovering = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const index = acts.findIndex((a) => a.id === active);
  const act = acts[index];
  const hint = act?.hint;
  const open = enabled && !!hint && closedFor !== active;

  const scheduleClose = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!hovering.current) setClosedFor(active);
    }, SHOW_FOR_MS);
  }, [active]);

  // Each newly offered hint tucks itself away after a few seconds.
  useEffect(() => {
    if (!open) return;
    scheduleClose();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [open, scheduleClose]);

  const toggleEnabled = useCallback((next: boolean) => writePref(next), []);
  const ready = mounted;

  // "G" toggles the guide (ignored while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key.toLowerCase() !== 'g' || e.metaKey || e.ctrlKey || e.altKey || t?.closest('input, textarea, select, [contenteditable="true"]')) return;
      toggleEnabled(!enabled);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, toggleEnabled]);

  if (!ready) return null;

  if (!enabled) {
    return (
      <button
        type="button"
        onClick={() => toggleEnabled(true)}
        className="fixed end-4 bottom-4 z-40 rounded-full border border-line bg-ink/90 px-3 py-1.5 text-[12px] text-faint backdrop-blur transition-colors hover:text-paper"
        data-testid="guide-show"
      >
        Show guide <kbd className="ms-1 font-mono text-[10px]">G</kbd>
      </button>
    );
  }

  return (
    <div
      className="fixed end-4 bottom-4 z-40 flex items-end gap-3"
      data-testid="guide"
      onMouseEnter={() => (hovering.current = true)}
      onMouseLeave={() => {
        hovering.current = false;
        if (open) scheduleClose();
      }}
    >
      <AnimatePresence>
        {open && hint ? (
          <motion.div
            key={active}
            role="status"
            aria-live="polite"
            initial={reduce ? false : { opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="relative mb-1 w-[min(19rem,calc(100vw-6rem))] max-sm:p-3 max-sm:pe-8 rounded-2xl border border-line bg-ink/95 p-4 pe-9 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.35)] backdrop-blur"
            data-testid="guide-hint"
          >
            <p className="meta">
              Guide · {pad2(index + 1)} {act?.label}
            </p>
            <p className="mt-1.5 text-[12.5px] leading-snug text-paper sm:text-[13.5px]">{hint}</p>
            <button
              type="button"
              onClick={() => toggleEnabled(false)}
              aria-label="Hide the guide (G)"
              title="Hide the guide (G)"
              className="absolute end-2.5 top-2.5 rounded-full p-1 text-faint hover:text-paper"
            >
              <X className="size-3.5" />
            </button>
            <span aria-hidden className="absolute -end-[5px] bottom-5 size-2.5 rotate-45 border-e border-t border-line bg-ink" />
          </motion.div>
        ) : null}
      </AnimatePresence>
      <button
        type="button"
        onClick={() => setClosedFor(open ? active : null)}
        aria-label={open ? 'Hide this hint' : 'Show the hint for this part of the story'}
        aria-expanded={open}
        className="group relative flex size-11 items-center justify-center rounded-full bg-paper text-ink shadow-[0_10px_30px_-12px_rgba(0,0,0,0.45)] transition-transform hover:scale-105"
        data-testid="guide-avatar"
      >
        <GuideFace looking={open} />
        {!open && hint ? <span aria-hidden className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full border-2 border-ink bg-teal" /> : null}
      </button>
    </div>
  );
}

/** The guide's face: two eyes that blink now and then and glance at the hint. */
function GuideFace({ looking }: { looking: boolean }) {
  return (
    <span className="flex items-center gap-[5px] transition-transform duration-300" style={{ transform: looking ? 'translateX(-2px)' : 'none' }}>
      <span className="h-[9px] w-[3.5px] rounded-full bg-ink [animation:guide-blink_4.2s_infinite]" />
      <span className="h-[9px] w-[3.5px] rounded-full bg-ink [animation:guide-blink_4.2s_infinite]" />
    </span>
  );
}
