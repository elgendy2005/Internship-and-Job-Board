import { cn } from '@/lib/utils';

/** The shared brand mark: a rising step, read as both a path and a ladder. Used by both sites. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-7 drop-shadow-[0_4px_10px_var(--glow)]', className)}>
      <defs>
        <linearGradient id="ijb-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--primary)" />
          <stop offset="100%" stopColor="var(--brand-2)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#ijb-mark)" />
      <path d="M8 22h5v-5h5v-5h6" fill="none" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="12" r="2.4" fill="white" fillOpacity="0.9" />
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
