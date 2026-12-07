'use client';

import { Download, Expand } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import Lightbox from 'yet-another-react-lightbox';
import Captions from 'yet-another-react-lightbox/plugins/captions';
import DownloadPlugin from 'yet-another-react-lightbox/plugins/download';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import 'yet-another-react-lightbox/plugins/captions.css';
import { cn } from '@/lib/utils';
import { CompareSlider, type CompareImage } from './compare-slider';

export interface StageImage extends CompareImage {
  id: string;
  type: string;
  filename: string;
}

/** Browser-frame mockup around a product screenshot. */
function BrowserFrame({ children, url }: { children: React.ReactNode; url?: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-ink-2 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.8)]">
      <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
        <span className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-rose/70" />
          <span className="size-2.5 rounded-full bg-amber/70" />
          <span className="size-2.5 rounded-full bg-teal/70" />
        </span>
        <span className="truncate rounded-md bg-ink-3 px-3 py-0.5 font-mono text-[11px] text-faint">{url ?? 'internships.example.com'}</span>
      </div>
      {children}
    </div>
  );
}

/**
 * All screenshots of one chapter: comparison sliders for before/after pairs, a hero shot,
 * and a gallery. Everything opens in a zoomable, downloadable lightbox.
 */
export function ScreenshotStage({
  pairs,
  images,
  chapterZip,
  pairZipBase,
}: {
  pairs: { id: string; before: StageImage; after: StageImage }[];
  images: StageImage[];
  chapterZip?: string;
  /** e.g. /api/journey/download/pair/<slug>; the pair id is appended. */
  pairZipBase?: string;
}) {
  const all: StageImage[] = [...pairs.flatMap((p) => [p.before, p.after]), ...images];
  const [index, setIndex] = useState(-1);
  const open = (img: StageImage) => setIndex(all.findIndex((i) => i.id === img.id));
  const [hero, ...gallery] = images;

  return (
    <div className="flex flex-col gap-10">
      {pairs.map((p) => (
        <CompareSlider key={p.id} before={p.before} after={p.after} onOpen={(w) => open(w === 'before' ? p.before : p.after)} zipHref={pairZipBase ? `${pairZipBase}/${p.id}` : undefined} />
      ))}

      {hero ? (
        <figure className="flex flex-col gap-3">
          <BrowserFrame>
            <button type="button" onClick={() => open(hero)} className="group relative block w-full" style={{ aspectRatio: `${hero.width} / ${Math.min(hero.height, Math.round(hero.width * 0.75))}` }} aria-label={`Open screenshot: ${hero.caption || hero.alt}`}>
              <Image src={hero.src} alt={hero.alt} fill sizes="(min-width: 1240px) 1100px, 92vw" className="object-cover object-top" />
              <span className="absolute end-3 bottom-3 rounded-full bg-ink/80 p-2 text-paper opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Expand className="size-4" />
              </span>
            </button>
          </BrowserFrame>
          <figcaption className="flex flex-wrap items-baseline justify-between gap-3 text-sm text-muted">
            <span>{hero.caption}</span>
            <a href={hero.download} className="inline-flex items-center gap-1.5 text-xs hover:text-paper">
              <Download className="size-3.5" /> {hero.filename}
            </a>
          </figcaption>
        </figure>
      ) : null}

      {gallery.length ? (
        <ul className={cn('grid gap-5', gallery.length === 1 ? 'md:grid-cols-1' : 'sm:grid-cols-2')}>
          {gallery.map((img) => (
            <li key={img.id} className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => open(img)}
                className="group relative overflow-hidden rounded-xl border border-line bg-ink-2"
                style={{ aspectRatio: '16 / 10' }}
                aria-label={`Open screenshot: ${img.caption || img.alt}`}
              >
                <Image src={img.src} alt={img.alt} fill sizes="(min-width: 640px) 50vw, 100vw" loading="lazy" className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.015]" />
              </button>
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm text-muted">{img.caption}</p>
                <a href={img.download} className="shrink-0 text-faint hover:text-paper" aria-label={`Download ${img.filename}`}>
                  <Download className="size-3.5" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {chapterZip && all.length > 1 ? (
        <a href={chapterZip} className="inline-flex items-center gap-2 self-start rounded-full border border-line px-4 py-2 text-sm text-muted transition-colors hover:border-amber hover:text-paper" data-testid="chapter-zip">
          <Download className="size-4" /> Download all {all.length} screenshots (.zip)
        </a>
      ) : null}

      <Lightbox
        open={index >= 0}
        index={Math.max(index, 0)}
        close={() => setIndex(-1)}
        plugins={[Zoom, Captions, DownloadPlugin]}
        zoom={{ maxZoomPixelRatio: 3, scrollToZoom: true }}
        captions={{ descriptionTextAlign: 'center' }}
        slides={all.map((i) => ({
          src: i.src,
          alt: i.alt,
          width: i.width,
          height: i.height,
          title: i.type === 'before' ? 'Before' : i.type === 'after' ? 'After' : undefined,
          description: i.caption,
          download: { url: i.download, filename: i.filename },
        }))}
      />
    </div>
  );
}
