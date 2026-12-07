import { LABELS, STATUS_PIPELINE, type ApplicationStatus } from '@ijb/shared';
import type { StatusChangeView } from '@ijb/shared';
import { Check, X } from 'lucide-react';
import { cn, formatDateTime } from '@/lib/utils';

/** The hiring pipeline: where an application is, and what is still ahead. */
export function StatusStepper({ status }: { status: ApplicationStatus }) {
  const rejected = status === 'REJECTED';
  const reachedIndex = rejected ? -1 : STATUS_PIPELINE.indexOf(status);
  return (
    <ol className="flex items-start" aria-label="Application progress">
      {STATUS_PIPELINE.map((s, i) => {
        const done = !rejected && i <= reachedIndex;
        const current = !rejected && i === reachedIndex;
        return (
          <li key={s} className="flex flex-1 flex-col items-center gap-2 text-center" aria-current={current ? 'step' : undefined}>
            <div className="relative flex w-full items-center justify-center">
              {i > 0 ? <span aria-hidden className={cn('absolute end-1/2 top-1/2 h-0.5 w-full -translate-y-1/2', done ? 'bg-brand' : 'bg-border')} /> : null}
              <span
                className={cn(
                  'relative z-10 flex size-9 items-center justify-center rounded-full border-2 bg-card text-xs font-semibold tabular transition-all',
                  done && 'border-transparent bg-brand text-white shadow-[0_6px_16px_-6px_var(--glow)]',
                  current && 'ring-4 ring-primary/15',
                  rejected && 'border-status-rejected/30 text-status-rejected',
                )}
              >
                {done && !current ? <Check className="size-4" /> : i + 1}
              </span>
            </div>
            <span className={cn('text-xs text-muted-foreground', current && 'font-semibold text-foreground')}>{LABELS.applicationStatus[s]}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function StatusTimeline({ history, viewer = 'staff' }: { history: StatusChangeView[]; viewer?: 'student' | 'staff' }) {
  const items = [...history].reverse();
  return (
    <ol className="relative flex flex-col gap-6 ps-7 before:absolute before:inset-y-1 before:start-[9px] before:w-px before:bg-border">
      {items.map((h, i) => (
        <li key={`${h.at}-${i}`} className="relative">
          <span
            className={cn(
              'absolute -start-7 top-0.5 flex size-[19px] items-center justify-center rounded-full border bg-card text-primary',
              h.to === 'REJECTED' && 'border-status-rejected/40 text-status-rejected',
              h.to === 'OFFER' && 'border-status-offer/40 text-status-offer',
            )}
          >
            {h.to === 'REJECTED' ? <X className="size-3" /> : <Check className="size-3" />}
          </span>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-sm font-medium">
              {h.from ? (
                <>
                  {LABELS.applicationStatus[h.from]} → {LABELS.applicationStatus[h.to]}
                </>
              ) : (
                'Application submitted'
              )}
            </p>
            <time className="text-xs text-muted-foreground tabular" dateTime={h.at}>
              {formatDateTime(h.at)}
            </time>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            by {h.changedByRole === 'STUDENT' ? (viewer === 'student' ? 'you' : 'the student') : LABELS.role[h.changedByRole as keyof typeof LABELS.role] ?? h.changedByRole}
          </p>
          {h.note ? <p className="mt-2 rounded-xl border bg-secondary/60 px-3.5 py-2.5 text-sm">{h.note}</p> : null}
        </li>
      ))}
    </ol>
  );
}
