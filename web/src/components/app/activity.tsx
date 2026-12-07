'use client';

import type { ActivityItem } from '@ijb/shared';
import { Bell, CheckCircle2, FilePlus2, GitPullRequestArrow, ScrollText, Send } from 'lucide-react';
import Link from 'next/link';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { useState } from 'react';
import { Skeleton } from '@/components/ui/misc';
import { cn, relativeTime } from '@/lib/utils';

const ICON: Record<ActivityItem['kind'], React.ComponentType<{ className?: string }>> = {
  application: FilePlus2,
  status: GitPullRequestArrow,
  review: CheckCircle2,
  submission: Send,
  audit: ScrollText,
};

export function ActivityList({ items, compact = false }: { items: ActivityItem[]; compact?: boolean }) {
  if (!items.length) return <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing yet. New events will appear here.</p>;
  return (
    <ol className="relative">
      {items.map((a, i) => {
        const Icon = ICON[a.kind];
        const body = (
          <div className={cn('flex gap-3 px-4 py-3 transition-colors', a.href && 'hover:bg-secondary/60')}>
            <div className="relative flex flex-col items-center">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-card text-primary">
                <Icon className="size-3.5" />
              </span>
              {i < items.length - 1 && !compact ? <span aria-hidden className="mt-1 w-px flex-1 bg-border" /> : null}
            </div>
            <div className="min-w-0 pb-1">
              <p className="text-[13px] leading-snug font-medium text-pretty">{a.title}</p>
              {a.detail ? <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{a.detail}</p> : null}
              <time dateTime={a.at} className="mt-1 block text-[11px] text-muted-foreground tabular">
                {relativeTime(a.at)}
              </time>
            </div>
          </div>
        );
        return <li key={a.id}>{a.href ? <Link href={a.href}>{body}</Link> : body}</li>;
      })}
    </ol>
  );
}

/** Bell popover. The feed is fetched only when opened, straight from the API (same origin). */
export function ActivityBell() {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    fetch('/api/me/activity', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? (r.json() as Promise<ActivityItem[]>) : Promise.reject(new Error(String(r.status)))))
      .then(setItems)
      .catch(() => setFailed(true));
  };
  return (
    <PopoverPrimitive.Root onOpenChange={(open) => open && load()}>
      <PopoverPrimitive.Trigger
        aria-label="Recent activity"
        data-testid="activity-bell"
        className="relative flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
      >
        <Bell className="size-[18px]" />
        <span aria-hidden className="absolute end-2 top-2 size-1.5 rounded-full bg-brand" />
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[min(92vw,380px)] overflow-hidden rounded-2xl border bg-popover shadow-lift data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <div className="flex items-center justify-between border-b px-4 py-3">
            <p className="text-sm font-semibold">Recent activity</p>
            <span className="text-[11px] text-muted-foreground">Scoped to your role</span>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {failed ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">Could not load activity.</p>
            ) : items ? (
              <ActivityList items={items} compact />
            ) : (
              <div className="space-y-3 p-4">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            )}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
