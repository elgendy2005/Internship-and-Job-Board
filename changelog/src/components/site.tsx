import Link from 'next/link';
import { cn } from '@/lib/utils';
import { COURSE } from '@/story/doc';
import { ThemeToggle } from './theme';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-7', className)}>
      <rect width="32" height="32" rx="8" fill="var(--paper)" />
      <path d="M8 22h5v-5h5v-5h6" fill="none" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="12" r="2.4" fill="var(--teal)" />
    </svg>
  );
}

const NAV = [
  { href: '/', label: 'Journey', always: true },
  { href: '/updates', label: 'Updates', always: true },
  { href: '/sprints', label: 'Sprints', always: false },
  { href: '/team', label: 'Team', always: true },
  { href: '/decisions', label: 'Decisions', always: false },
  { href: '/releases', label: 'Releases', always: false },
];

export function SiteHeader() {
  const platform = process.env.WEB_URL || 'http://localhost:3000';
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-ink/80 backdrop-blur-md">
      <div className="flex h-14 w-full items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Development Journey home">
          <LogoMark />
          <span className="hidden text-sm font-medium sm:inline">
            Internship &amp; Job Board <span className="text-faint">/ Journey</span>
          </span>
        </Link>
        <nav aria-label="Sections" className="flex items-center gap-0.5 overflow-x-auto text-[13px]">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn('whitespace-nowrap rounded-full px-2.5 py-1.5 text-muted transition-colors hover:text-paper', !n.always && 'hidden md:inline')}
            >
              {n.label}
            </Link>
          ))}
          <ThemeToggle className="ms-1.5" />
          <a href={platform} className="ms-1.5 hidden whitespace-nowrap rounded-full bg-paper px-3 py-1.5 font-medium text-ink transition-opacity hover:opacity-85 sm:inline">
            Open the platform
          </a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-32 border-t border-line">
      <div className="wrap grid gap-8 py-12 text-sm text-muted md:grid-cols-[1.5fr_1fr]">
        <div>
          <p className="font-display text-xl text-paper">A record, not a brochure.</p>
          <p className="mt-3 max-w-xl leading-relaxed">
            The story is built from the team&apos;s project documentation, the repository&apos;s Gherkin features, its git history, the merged pull requests and recorded test runs.
            Anything the documentation still marks as “to complete” is shown as pending, never filled in.
          </p>
        </div>
        <div className="flex flex-col gap-2 md:items-end">
          <span>
            {COURSE.code} {COURSE.name} · {COURSE.group}
          </span>
          <span>
            {COURSE.instructor} · Teaching assistants {COURSE.teachingAssistants.join(' and ')}
          </span>
          <a className="hover:text-paper" href="/api/journey/download/all">
            Download the complete screenshot archive (.zip)
          </a>
          <span className="text-faint">
            Visual style inspired by{' '}
            <a className="underline decoration-line underline-offset-4 hover:text-paper" href="https://github.com/evilrabbit/lifeline" target="_blank" rel="noopener noreferrer">
              Lifeline
            </a>{' '}
            by Evil Rabbit (MIT).
          </span>
        </div>
      </div>
    </footer>
  );
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    verified: ['Verified', 'border-teal/50 text-teal'],
    completed: ['Completed', 'border-paper/40 text-paper'],
    in_progress: ['In progress', 'border-line text-muted'],
    planned: ['Planned', 'border-line text-faint'],
  };
  const [label, cls] = map[status] ?? [status, 'border-line text-muted'];
  return <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider', cls)}>{label}</span>;
}

export function StoryChip({ id, title }: { id: string; title?: string }) {
  return (
    <a
      href={`https://modagemy.atlassian.net/browse/${id}`}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      className="inline-flex items-center rounded-md border border-line bg-ink-2 px-2 py-0.5 font-mono text-[11px] text-muted hover:border-amber hover:text-paper"
    >
      {id}
    </a>
  );
}

export function NotImplementedPanel({ text }: { text: string }) {
  return (
    <div className="flex aspect-[16/9] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line bg-[repeating-linear-gradient(135deg,transparent,transparent_12px,rgba(255,255,255,0.02)_12px,rgba(255,255,255,0.02)_24px)] p-6 text-center">
      <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-faint">Before</span>
      <p className="font-display text-xl text-muted">Not implemented yet</p>
      <p className="max-w-sm text-sm text-faint">{text}</p>
    </div>
  );
}
