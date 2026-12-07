import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { cn, withParams } from '@/lib/utils';

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
  back,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back ? (
          <Link href={back.href} className="mb-3 inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-3.5 rtl:rotate-180" /> {back.label}
          </Link>
        ) : null}
        {eyebrow ? <div className="mb-1.5 text-xs font-medium uppercase tracking-[0.08em] text-primary">{eyebrow}</div> : null}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground text-pretty">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Inbox,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed bg-card/50 px-6 py-14 text-center', className)}>
      <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-secondary">
        <Icon className="size-5 text-muted-foreground" />
      </div>
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Pagination({
  page,
  pageCount,
  total,
  path,
  params,
}: {
  page: number;
  pageCount: number;
  total: number;
  path: string;
  params: Record<string, string | undefined>;
}) {
  if (pageCount <= 1) return <p className="mt-4 text-xs text-muted-foreground tabular">{total} result{total === 1 ? '' : 's'}</p>;
  const link = (p: number) => withParams(path, params, { page: p === 1 ? undefined : p });
  return (
    <nav aria-label="Pagination" className="mt-6 flex items-center justify-between gap-4">
      <p className="text-xs text-muted-foreground tabular">
        Page {page} of {pageCount} · {total} results
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={link(page - 1)} className={buttonVariants({ variant: 'outline', size: 'sm' })} rel="prev">
            <ChevronLeft className="rtl:rotate-180" /> Previous
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link href={link(page + 1)} className={buttonVariants({ variant: 'outline', size: 'sm' })} rel="next">
            Next <ChevronRight className="rtl:rotate-180" />
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

export function StatCard({
  label,
  value,
  hint,
  href,
  accent,
}: {
  label: string;
  value: number | string;
  hint?: React.ReactNode;
  href?: string;
  accent?: boolean;
}) {
  const body = (
    <div
      className={cn(
        'group flex h-full flex-col justify-between rounded-xl border bg-card p-4 transition-colors',
        href && 'hover:border-foreground/20',
        accent && 'border-primary/30 bg-accent/40',
      )}
    >
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="text-[28px] font-semibold leading-none tracking-tight tabular">{value}</div>
        {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}

export function Section({ title, description, actions, children, className }: { title: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-xl border bg-card', className)}>
      <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
          {description ? <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p> : null}
        </div>
        {actions}
      </div>
      <div>{children}</div>
    </section>
  );
}

export function DefinitionList({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{i.label}</dt>
          <dd className="mt-1 text-sm">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
