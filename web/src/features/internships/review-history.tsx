import { LABELS } from '@ijb/shared';
import type { ReviewEventView } from '@ijb/api/domain';
import { cn, formatDateTime } from '@/lib/utils';

const LABEL: Record<ReviewEventView['decision'], string> = {
  SUBMITTED: 'Submitted for review',
  RESUBMITTED: 'Edited and resubmitted',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
};

export function ReviewHistory({ events }: { events: ReviewEventView[] }) {
  if (!events.length) return <p className="text-sm text-muted-foreground">No review activity yet.</p>;
  return (
    <ol className="flex flex-col gap-4" data-testid="review-history">
      {[...events].reverse().map((e, i) => (
        <li key={`${e.at}-${i}`} className="flex gap-3">
          <span
            className={cn(
              'mt-1.5 size-2 shrink-0 rounded-full bg-muted-foreground/40',
              e.decision === 'APPROVED' && 'bg-status-approved',
              e.decision === 'REJECTED' && 'bg-status-rejected',
            )}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium">{LABEL[e.decision]}</p>
            <p className="text-xs text-muted-foreground">
              {formatDateTime(e.at)} · {LABELS.role[e.actorRole as keyof typeof LABELS.role] ?? e.actorRole}
            </p>
            {e.reason ? <p className="mt-1.5 rounded-md bg-secondary px-3 py-2 text-sm">{e.reason}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
