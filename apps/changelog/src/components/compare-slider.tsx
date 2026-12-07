'use client';

import { Download, Maximize2, MoveHorizontal } from 'lucide-react';
import Image from 'next/image';
import { useCallback, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface CompareImage {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
  download: string;
}

/**
 * Before / after comparison. Desktop: a draggable slider over the two screenshots,
 * driven by a real range input so it works with keyboard and screen readers.
 * Mobile: the two images stacked, with labels.
 */
export function CompareSlider({
  before,
  after,
  onOpen,
  zipHref,
}: {
  before: CompareImage;
  after: CompareImage;
  onOpen?: (which: 'before' | 'after') => void;
  zipHref?: string;
}) {
  const [pos, setPos] = useState(50);
  const [mode, setMode] = useState<'slider' | 'side'>('slider');
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const setFromClientX = useCallback((x: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    const rtl = getComputedStyle(box.current!).direction === 'rtl';
    const p = ((x - r.left) / r.width) * 100;
    setPos(Math.min(100, Math.max(0, rtl ? 100 - p : p)));
  }, []);

  const ratio = `${after.width} / ${after.height}`;

  return (
    <figure className="flex flex-col gap-4">
      <div className="hidden items-center justify-between gap-3 md:flex">
        <div className="inline-flex rounded-full border border-line p-0.5 text-xs" role="group" aria-label="Comparison layout">
          {(['slider', 'side'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={cn('rounded-full px-3 py-1 text-muted transition-colors', mode === m && 'bg-paper text-ink')}
            >
              {m === 'slider' ? 'Slider' : 'Side by side'}
            </button>
          ))}
        </div>
        <div className="flex gap-2 text-xs">
          <a href={before.download} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-muted hover:text-paper">
            <Download className="size-3.5" /> Before
          </a>
          <a href={after.download} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-muted hover:text-paper">
            <Download className="size-3.5" /> After
          </a>
          {zipHref ? (
            <a href={zipHref} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-muted hover:text-paper">
              <Download className="size-3.5" /> Pair (.zip)
            </a>
          ) : null}
        </div>
      </div>

      {/* Desktop slider */}
      {mode === 'slider' ? (
        <div
          ref={box}
          className="relative hidden cursor-ew-resize touch-none select-none overflow-hidden rounded-xl border border-line bg-ink-2 md:block"
          style={{ aspectRatio: ratio }}
          onPointerDown={(e) => {
            dragging.current = true;
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            setFromClientX(e.clientX);
          }}
          onPointerMove={(e) => dragging.current && setFromClientX(e.clientX)}
          onPointerUp={() => (dragging.current = false)}
          data-testid="compare-slider"
        >
          <Image src={after.src} alt={after.alt} fill sizes="(min-width: 1240px) 1100px, 90vw" className="object-cover object-top" />
          <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
            <Image src={before.src} alt={before.alt} fill sizes="(min-width: 1240px) 1100px, 90vw" className="object-cover object-top" />
          </div>
          <span className="pointer-events-none absolute start-3 top-3 rounded-full bg-ink/80 px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-paper">Before</span>
          <span className="pointer-events-none absolute end-3 top-3 rounded-full bg-amber px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-ink">After</span>
          <div className="pointer-events-none absolute inset-y-0 w-px bg-amber" style={{ left: `${pos}%` }}>
            <span className="absolute top-1/2 left-1/2 flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-amber bg-ink text-amber shadow-lg">
              <MoveHorizontal className="size-4" />
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(pos)}
            onChange={(e) => setPos(Number(e.target.value))}
            aria-label="Reveal before or after"
            aria-valuetext={`${Math.round(pos)}% before`}
            className="absolute inset-x-0 bottom-0 h-full w-full cursor-ew-resize opacity-0"
          />
          <div className="absolute end-3 bottom-3 flex gap-2">
            <button type="button" onClick={() => onOpen?.('before')} className="rounded-full bg-ink/80 p-2 text-paper hover:bg-ink" aria-label="Open before image full screen">
              <Maximize2 className="size-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Side by side on desktop (toggle) and always stacked on mobile */}
      <div className={cn('grid gap-4', mode === 'side' ? 'md:grid-cols-2' : 'md:hidden')}>
        {([['Before', before, 'before'], ['After', after, 'after']] as const).map(([label, img, which]) => (
          <div key={label} className="flex flex-col gap-2">
            <button type="button" onClick={() => onOpen?.(which)} className="group relative overflow-hidden rounded-xl border border-line bg-ink-2 text-start" style={{ aspectRatio: `${img.width} / ${img.height}` }}>
              <Image src={img.src} alt={img.alt} fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.01]" />
              <span className={cn('absolute start-3 top-3 rounded-full px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest', which === 'after' ? 'bg-amber text-ink' : 'bg-ink/80 text-paper')}>
                {label}
              </span>
            </button>
            <p className="text-sm text-muted">{img.caption}</p>
            <a href={img.download} className="inline-flex items-center gap-1.5 self-start text-xs text-muted hover:text-paper md:hidden">
              <Download className="size-3.5" /> Download {label.toLowerCase()}
            </a>
          </div>
        ))}
      </div>

      {mode === 'slider' ? (
        <figcaption className="hidden gap-6 text-sm text-muted md:grid md:grid-cols-2">
          <p>
            <span className="font-mono text-[11px] uppercase tracking-widest text-faint">Before · </span>
            {before.caption}
          </p>
          <p>
            <span className="font-mono text-[11px] uppercase tracking-widest text-amber">After · </span>
            {after.caption}
          </p>
        </figcaption>
      ) : null}
    </figure>
  );
}
