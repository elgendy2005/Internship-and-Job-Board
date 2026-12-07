import { LABELS } from '@ijb/shared';
import type { ChangelogEntryView } from '@ijb/api/domain';
import Image from 'next/image';
import Link from 'next/link';
import { StatusPill, StoryChip } from '@/components/site';
import { imageSrc } from './images';
import { formatCalendarDate, pad2 } from './utils';

export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="border-b border-line pt-20 pb-12">
      <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-amber">{eyebrow}</div>
      <h1 className="mt-4 font-display text-5xl leading-none sm:text-6xl">{title}</h1>
      {children ? <div className="mt-5 max-w-2xl text-lg text-muted">{children}</div> : null}
    </div>
  );
}

export function EntryRow({ entry, field = 'summary' }: { entry: ChangelogEntryView; field?: 'summary' | 'technical' }) {
  const cover = entry.images.find((i) => i.type !== 'before') ?? entry.images[0];
  return (
    <li className="grid gap-6 border-b border-line py-10 md:grid-cols-[140px_1fr_260px]">
      <div className="font-mono text-xs text-faint">
        <div className="text-amber">{pad2(entry.chapter)}</div>
        <div className="mt-1">{formatCalendarDate(entry.date, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
        <div className="mt-1">Sprint {entry.sprint}</div>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={entry.workStatus} />
          <span className="font-mono text-[11px] uppercase tracking-wider text-faint">{entry.category}</span>
        </div>
        <h2 className="mt-3 font-display text-3xl">
          <Link href={`/features/${entry.slug}`} className="hover:text-amber">
            {entry.title}
          </Link>
        </h2>
        <p className="mt-3 line-clamp-4 whitespace-pre-line leading-relaxed text-muted">{entry[field] || entry.summary}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {entry.storyIds.map((id) => (
            <StoryChip key={id} id={id} />
          ))}
        </div>
      </div>
      {cover ? (
        <Link href={`/features/${entry.slug}`} className="relative hidden overflow-hidden rounded-xl border border-line md:block" style={{ aspectRatio: '16/10' }}>
          <Image src={imageSrc(cover)} alt={cover.alt} fill sizes="260px" className="object-cover object-top" />
        </Link>
      ) : (
        <div className="hidden md:block" />
      )}
    </li>
  );
}

export const categoryLabel = (c: string) => c[0]!.toUpperCase() + c.slice(1);
export { LABELS };
