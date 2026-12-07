import { LABELS, STATUS_PIPELINE, type ApplicationStatus } from '@ijb/shared';
import type { StatusChangeView } from '@ijb/api/domain';
import { Check, X } from 'lucide-react';
import { cn, formatDateTime } from '@/lib/utils';

/** The hiring pipeline: where an application is, and what is still ahead. */
export function StatusStepper({ status }: { status: ApplicationStatus }) {
  const rejected = status === 'REJECTED';
  const reachedIndex = rejected ? -1 : STATUS_PIPELINE.indexOf(status);
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Application progress">
      {STATUS_PIPELINE.map((s, i) => {
        const done = !rejected && i <= reachedIndex;
        const current = !rejected && i === reachedIndex;
        return (
          <li key={s} className="flex flex-col gap-2" aria-current={current ? 'step' : undefined}>
            <div className={cn('h-1.5 rounded-full bg-secondary', done && 'bg-primary', rejected && 'bg-status-rejected/25')} />
            <span className={cn('text-xs text-muted-foreground', current && 'font-medium text-foreground')}>{LABELS.applicationStatus[s]}</span>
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
              'absolute -start-7 top-0.5 flex size-[19px] items-center justify-center rounded-full border bg-card',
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
          {h.note ? <p className="mt-2 rounded-md bg-secondary px-3 py-2 text-sm">{h.note}</p> : null}
        </li>
      ))}
    </ol>
  );
}
