'use client';

import { Bookmark } from 'lucide-react';
import { useOptimistic, useTransition } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { toggleSavedAction } from './actions';

/** Bookmark toggle with an optimistic state; the API is the source of truth. */
export function SaveButton({ internshipId, saved, className, withLabel = false }: { internshipId: string; saved: boolean; className?: string; withLabel?: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={optimistic}
      aria-label={optimistic ? 'Remove from saved' : 'Save internship'}
      data-testid="save-internship"
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic);
          const r = await toggleSavedAction(internshipId, !optimistic);
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
        })
      }
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-lg border bg-card/90 text-muted-foreground shadow-xs backdrop-blur transition-colors hover:text-foreground',
        withLabel ? 'h-9 px-3 text-sm font-medium' : 'size-8',
        optimistic && 'border-primary/30 bg-accent text-accent-foreground',
        className,
      )}
    >
      <Bookmark className={cn('size-4', optimistic && 'fill-current')} />
      {withLabel ? (optimistic ? 'Saved' : 'Save') : null}
    </button>
  );
}
