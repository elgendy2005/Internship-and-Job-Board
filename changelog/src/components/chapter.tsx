import { storyById } from '@ijb/shared';
import type { ChangelogEntryView } from '@ijb/shared';
import { comparisonPairs, downloadHref, fileNameFor, imageSrc } from '@/lib/images';
import { formatCalendarDate, pad2 } from '@/lib/utils';
import { Reveal } from './motion';
import { ScreenshotStage, type StageImage } from './screenshot-stage';
import { NotImplementedPanel, StatusPill, StoryChip } from './site';

export function toStage(entry: ChangelogEntryView, img: ChangelogEntryView['images'][number]): StageImage {
  return {
    id: img.id,
    type: img.type,
    src: imageSrc(img),
    alt: img.alt,
    caption: img.caption,
    width: img.width,
    height: img.height,
    download: downloadHref(entry.slug, img.id),
    filename: fileNameFor(img),
  };
}

const BLOCKS: { key: 'problem' | 'implementation' | 'technical' | 'collaboration' | 'testing'; label: string }[] = [
  { key: 'problem', label: 'The problem' },
  { key: 'implementation', label: 'What we built' },
  { key: 'technical', label: 'How it works' },
  { key: 'collaboration', label: 'Collaboration' },
  { key: 'testing', label: 'How it was tested' },
];

/** One chapter of the journey: narrative, evidence and screenshots. */
export function Chapter({ entry }: { entry: ChangelogEntryView }) {
  const { pairs, rest } = comparisonPairs(entry.images);
  const hasBefore = entry.images.some((i) => i.type === 'before');
  return (
    <section id={`chapter-${entry.slug}`} aria-labelledby={`title-${entry.slug}`} className="border-t border-line pt-16 pb-24" data-testid="chapter">
      <Reveal>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] uppercase tracking-[0.18em] text-faint">
          <span className="text-amber">Chapter {pad2(entry.chapter)}</span>
          <span>{formatCalendarDate(entry.date)}</span>
          <span title={entry.dateIsVerified ? 'Date backed by a commit or dated document' : 'Date not yet verified'}>
            {entry.dateIsVerified ? '✓ verified date' : 'date unverified'}
          </span>
          <span>Sprint {entry.sprint} (planned)</span>
          <StatusPill status={entry.workStatus} />
        </div>
        {entry.tagline ? <p className="mt-6 font-display text-xl text-muted italic sm:text-2xl">{entry.tagline}</p> : null}
        <h2 id={`title-${entry.slug}`} className="mt-2 max-w-4xl font-display text-4xl leading-[1.05] text-balance sm:text-6xl">
          {entry.title}
        </h2>
        <p className="mt-6 max-w-3xl text-lg leading-relaxed text-muted text-pretty">{entry.summary}</p>
        {entry.storyIds.length ? (
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="text-xs text-faint">User stories</span>
            {entry.storyIds.map((id) => (
              <StoryChip key={id} id={id} title={storyById(id)?.title} />
            ))}
          </div>
        ) : null}
      </Reveal>

      {entry.images.length ? (
        <Reveal className="mt-14">
          <ScreenshotStage
            pairs={pairs.map((p) => ({ id: p.id, before: toStage(entry, p.before), after: toStage(entry, p.after) }))}
            images={rest.map((i) => toStage(entry, i))}
            chapterZip={`/api/journey/download/entry/${entry.slug}`}
            pairZipBase={`/api/journey/download/pair/${entry.slug}`}
          />
        </Reveal>
      ) : null}
      {!hasBefore && entry.category !== 'foundation' && entry.category !== 'collaboration' && entry.category !== 'testing' && entry.images.length ? (
        <Reveal className="mt-8 max-w-md">
          <NotImplementedPanel text="This capability did not exist in the Sprint 0 walking skeleton, so there is no earlier screen to compare against." />
        </Reveal>
      ) : null}

      <div className="mt-16 grid gap-x-12 gap-y-10 md:grid-cols-2">
        {BLOCKS.filter((b) => entry[b.key]).map((b, i) => (
          <Reveal key={b.key} delay={i * 0.05}>
            <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-amber">{b.label}</h3>
            <div className="mt-3 space-y-3 whitespace-pre-line text-[15px] leading-relaxed text-paper/85">{entry[b.key]}</div>
          </Reveal>
        ))}
      </div>

      <Reveal className="mt-12 flex flex-wrap items-start gap-x-10 gap-y-4 border-t border-line pt-6 text-sm">
        <div>
          <span className="block font-mono text-[11px] uppercase tracking-[0.2em] text-faint">Contributors</span>
          {entry.contributors.length ? (
            <ul className="mt-2 flex flex-col gap-1">
              {entry.contributors.map((c) => (
                <li key={c.memberId}>
                  <span className="text-paper">{c.name}</span>
                  {c.contribution ? <span className="text-muted">: {c.contribution}</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-muted">Pending verification by the Product Owner.</p>
          )}
        </div>
        {entry.links.length ? (
          <div>
            <span className="block font-mono text-[11px] uppercase tracking-[0.2em] text-faint">Evidence</span>
            <ul className="mt-2 flex flex-col gap-1">
              {entry.links.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-muted underline decoration-line underline-offset-4 hover:text-paper">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <a href={`/features/${entry.slug}`} className="ms-auto self-end text-muted hover:text-paper">
          Read as a single page →
        </a>
      </Reveal>
    </section>
  );
}
