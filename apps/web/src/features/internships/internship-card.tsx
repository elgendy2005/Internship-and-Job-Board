import { LABELS } from '@ijb/core';
import type { InternshipView } from '@ijb/services';
import { Building2, CalendarClock, MapPin } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/app/badges';
import { cn, formatCalendarDate } from '@/lib/utils';

export function CompanyMark({ name, logoUrl, className }: { name: string; logoUrl: string | null; className?: string }) {
  return (
    <div className={cn('flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-secondary text-sm font-semibold text-foreground/70', className)}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary company logo hosts
        <img src={logoUrl} alt="" className="size-full object-contain p-1" referrerPolicy="no-referrer" />
      ) : (
        name.slice(0, 1).toUpperCase()
      )}
    </div>
  );
}

export function DeadlineLabel({ internship, now = Date.now() }: { internship: InternshipView; now?: number }) {
  if (internship.deadlinePassed || !internship.isOpen) {
    return <Badge tone="neutral">Closed</Badge>;
  }
  const days = Math.floor((new Date(internship.deadlineAt).getTime() - now) / 86_400_000);
  if (days <= 3) return <Badge tone="warn">{days <= 0 ? 'Closes today' : `Closes in ${days} day${days === 1 ? '' : 's'}`}</Badge>;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <CalendarClock className="size-3.5" /> Apply by {formatCalendarDate(internship.deadlineDate)}
    </span>
  );
}

export function InternshipCard({ internship, appliedStatus }: { internship: InternshipView; appliedStatus?: string | null }) {
  return (
    <Link
      href={`/internships/${internship.id}`}
      className="group flex h-full flex-col rounded-xl border bg-card p-5 transition-[border,box-shadow] hover:border-foreground/20 hover:shadow-[0_2px_12px_-4px_rgba(0,0,0,0.08)]"
      data-testid="internship-card"
    >
      <div className="flex items-start gap-3">
        <CompanyMark name={internship.company.name} logoUrl={internship.company.logoUrl} />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-tight group-hover:text-primary">{internship.title}</h3>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-muted-foreground">
            <Building2 className="size-3.5 shrink-0" /> {internship.company.name}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-foreground/80">
        <span className="inline-flex items-center gap-1">
          <MapPin className="size-3.5 text-muted-foreground" /> {internship.location}
        </span>
        {internship.location.toLowerCase() !== LABELS.workArrangement[internship.workArrangement].toLowerCase() ? (
          <>
            <span className="text-muted-foreground">·</span>
            <span>{LABELS.workArrangement[internship.workArrangement]}</span>
          </>
        ) : null}
        <span className="text-muted-foreground">·</span>
        <span>{LABELS.internshipType[internship.type]}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {internship.skills.slice(0, 4).map((s) => (
          <span key={s} className="rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
            {s}
          </span>
        ))}
        {internship.skills.length > 4 ? <span className="px-1 text-xs text-muted-foreground">+{internship.skills.length - 4}</span> : null}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 pt-5">
        <DeadlineLabel internship={internship} />
        {appliedStatus ? <Badge tone="accent">Applied</Badge> : <span className="text-xs text-muted-foreground tabular">{internship.positions} position{internship.positions === 1 ? '' : 's'}</span>}
      </div>
    </Link>
  );
}
