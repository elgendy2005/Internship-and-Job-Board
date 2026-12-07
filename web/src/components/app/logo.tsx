import { cn } from '@/lib/utils';

/** The shared brand mark: a rising step, read as both a path and a ladder. Used by both sites. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-7', className)}>
      <rect width="32" height="32" rx="8" className="fill-foreground" />
      <path d="M8 22h5v-5h5v-5h6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="text-background" />
      <circle cx="24" cy="12" r="2.4" className="fill-[oklch(0.75_0.13_180)]" />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {compact ? null : (
        <span className="text-[15px] font-semibold leading-tight tracking-tight">
          Internship<span className="text-muted-foreground"> &amp; </span>Job Board
        </span>
      )}
    </span>
  );
}
