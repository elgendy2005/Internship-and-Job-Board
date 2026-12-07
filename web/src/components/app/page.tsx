import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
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
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back ? (
          <Link
            href={back.href}
            className="mb-3 inline-flex items-center gap-1 rounded-md text-[13px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <ChevronLeft className="size-3.5 rtl:rotate-180" /> {back.label}
          </Link>
        ) : null}
        {eyebrow ? (
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-primary">{eyebrow}</div>
        ) : null}
        <h1 className="text-[26px] font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground text-pretty">{description}</p> : null}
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
    <div className={cn('relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed bg-card/60 px-6 py-16 text-center', className)}>
      <div aria-hidden className="bg-dots pointer-events-none absolute inset-0 [mask-image:radial-gradient(circle_at_center,black,transparent_65%)] opacity-60" />
      <div className="relative mb-5 flex size-14 items-center justify-center rounded-2xl border bg-card shadow-soft">
        <div aria-hidden className="absolute -inset-3 -z-10 rounded-full bg-glow blur-2xl" />
        <Icon className="size-6 text-primary" />
      </div>
      <h3 className="relative text-base font-semibold">{title}</h3>
      {description ? <p className="relative mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      {action ? <div className="relative mt-6">{action}</div> : null}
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

/** A tiny server-rendered trend line. */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return null;
  const w = 120;
  const h = 36;
  const max = Math.max(1, ...values);
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => [i * step, h - 3 - (v / max) * (h - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const id = `spark-${values.join('-').slice(0, 40)}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden className={cn('h-9 w-28 overflow-visible', className)}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w} ${h} L0 ${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke="var(--primary)" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function StatCard({
  label,
  value,
  hint,
  href,
  accent,
  icon: Icon,
  trend,
  delta,
}: {
  label: string;
  value: number | string;
  hint?: React.ReactNode;
  href?: string;
  accent?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
  /** Recent values for a sparkline. */
  trend?: number[];
  /** Change vs. the previous period, e.g. +3 or -1. */
  delta?: number;
}) {
  const body = (
    <div
      className={cn(
        'group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border bg-card p-5 shadow-soft transition-all duration-200',
        href && 'hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lift',
        accent && 'ring-gradient border-transparent',
      )}
    >
      {accent ? <div aria-hidden className="pointer-events-none absolute -end-10 -top-10 size-32 rounded-full bg-glow blur-2xl" /> : null}
      <div className="relative flex items-center justify-between gap-2">
        <div className="text-[13px] font-medium text-muted-foreground">{label}</div>
        {Icon ? (
          <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <Icon className="size-4" />
          </span>
        ) : null}
      </div>
      <div className="relative mt-4 flex items-end justify-between gap-2">
        <div>
          <div className="text-[30px] font-semibold leading-none tracking-tight tabular">{value}</div>
          {delta !== undefined || hint ? (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              {delta !== undefined ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium tabular',
                    delta > 0 && 'bg-status-approved/12 text-status-approved',
                    delta < 0 && 'bg-status-rejected/12 text-status-rejected',
                    delta === 0 && 'bg-secondary',
                  )}
                >
                  {delta > 0 ? <ArrowUpRight className="size-3" /> : delta < 0 ? <ArrowDownRight className="size-3" /> : null}
                  {delta > 0 ? `+${delta}` : delta}
                </span>
              ) : null}
              {hint}
            </div>
          ) : null}
        </div>
        {trend ? <Sparkline values={trend} /> : null}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full rounded-2xl">
      {body}
    </Link>
  ) : (
    body
  );
}

export function Section({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('overflow-hidden rounded-2xl border bg-card shadow-soft', className)}>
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
        <div key={i.label} className="rounded-xl bg-secondary/50 px-3.5 py-3">
          <dt className="text-xs font-medium text-muted-foreground">{i.label}</dt>
          <dd className="mt-1 text-sm font-medium">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
