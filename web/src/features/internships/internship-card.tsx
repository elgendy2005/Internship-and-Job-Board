import { LABELS, type ApplicationStatus, type InternshipView } from '@ijb/shared';
import { ArrowUpRight, CalendarClock, MapPin, Users } from 'lucide-react';
import Link from 'next/link';
import { Badge, StatusBadge } from '@/components/app/badges';
import { Monogram } from '@/components/ui/misc';
import { cn, formatCalendarDate } from '@/lib/utils';
import { SaveButton } from './save-button';

export function CompanyMark({ name, logoUrl, className }: { name: string; logoUrl: string | null; className?: string }) {
  if (!logoUrl) return <Monogram name={name} className={className} />;
  return (
    <div className={cn('flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-white', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary company logo hosts */}
      <img src={logoUrl} alt="" className="size-full object-contain p-1" referrerPolicy="no-referrer" />
    </div>
  );
}

export function DeadlineLabel({ internship }: { internship: InternshipView }) {
  if (internship.deadlinePassed || !internship.isOpen) {
    return <Badge tone="neutral">Closed</Badge>;
  }
  const days = internship.daysLeft; // computed on the server at request time
  if (days <= 3) return <Badge tone="warn">{days <= 0 ? 'Closes today' : `Closes in ${days} day${days === 1 ? '' : 's'}`}</Badge>;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <CalendarClock className="size-3.5" /> Apply by {formatCalendarDate(internship.deadlineDate)}
    </span>
  );
}

/** Ring that empties as the deadline approaches (30 days = full). */
function DeadlineRing({ internship }: { internship: InternshipView }) {
  if (internship.deadlinePassed || !internship.isOpen) return null;
  const pct = Math.max(0.04, Math.min(1, (internship.daysLeft + 1) / 30));
  const r = 9;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 24 24" className="size-6 -rotate-90" aria-hidden>
      <circle cx="12" cy="12" r={r} fill="none" stroke="var(--secondary)" strokeWidth="3" />
      <circle
        cx="12"
        cy="12"
        r={r}
        fill="none"
        stroke={internship.daysLeft <= 3 ? 'var(--status-pending)' : 'var(--primary)'}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={`${c * pct} ${c}`}
      />
    </svg>
  );
}

export function InternshipCard({
  internship,
  appliedStatus,
  saved,
}: {
  internship: InternshipView;
  appliedStatus?: ApplicationStatus | null;
  /** Only passed for students; shows the bookmark toggle. */
  saved?: boolean;
}) {
  return (
    <div className="group relative h-full" data-testid="internship-card">
      <Link
        href={`/internships/${internship.id}`}
        className="flex h-full flex-col rounded-2xl border bg-card p-5 shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-lift"
      >
        <div className="flex items-start gap-3.5 pe-9">
          <CompanyMark name={internship.company.name} logoUrl={internship.company.logoUrl} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-muted-foreground">{internship.company.name}</p>
            <h3 className="mt-0.5 line-clamp-2 text-[15.5px] font-semibold leading-snug tracking-tight transition-colors group-hover:text-primary">
              {internship.title}
            </h3>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-secondary-foreground">
            <MapPin className="size-3" /> {internship.location}
          </span>
          {internship.location.toLowerCase() !== LABELS.workArrangement[internship.workArrangement].toLowerCase() ? (
            <span className="rounded-full bg-secondary px-2.5 py-1 text-secondary-foreground">{LABELS.workArrangement[internship.workArrangement]}</span>
          ) : null}
          <span className="rounded-full bg-accent px-2.5 py-1 font-medium text-accent-foreground">{LABELS.internshipType[internship.type]}</span>
        </div>
        <div className="mt-3 mb-5 flex flex-wrap gap-1.5">
          {internship.skills.slice(0, 4).map((s) => (
            <span key={s} className="rounded-md border px-2 py-0.5 text-xs text-foreground/75">
              {s}
            </span>
          ))}
          {internship.skills.length > 4 ? <span className="px-1 text-xs text-muted-foreground">+{internship.skills.length - 4}</span> : null}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 border-t pt-4">
          <div className="flex items-center gap-2">
            <DeadlineRing internship={internship} />
            <DeadlineLabel internship={internship} />
          </div>
          {appliedStatus ? (
            <StatusBadge status={appliedStatus} />
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular">
              <Users className="size-3.5" /> {internship.positions}
              <ArrowUpRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
            </span>
          )}
        </div>
      </Link>
      {saved !== undefined ? <SaveButton internshipId={internship.id} saved={saved} className="absolute end-4 top-4" /> : null}
    </div>
  );
}
