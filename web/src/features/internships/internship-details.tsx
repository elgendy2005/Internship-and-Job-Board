import { LABELS } from '@ijb/shared';
import type { InternshipView } from '@ijb/shared';
import { Building2, CalendarClock, Clock, ExternalLink, Globe, MapPin, Users, Wallet } from 'lucide-react';
import { formatCalendarDate } from '@/lib/utils';
import { CompanyMark } from './internship-card';

/** Full posting content, shared by the public page, the recruiter view and the review screen. */
export function InternshipDetails({ internship, headingLevel = 'h1' }: { internship: InternshipView; headingLevel?: 'h1' | 'h2' }) {
  const Heading = headingLevel;
  const facts = [
    { icon: MapPin, label: 'Location', value: internship.location },
    { icon: Building2, label: 'Arrangement', value: LABELS.workArrangement[internship.workArrangement] },
    { icon: Clock, label: 'Duration', value: `${internship.durationWeeks} week${internship.durationWeeks === 1 ? '' : 's'}` },
    { icon: Users, label: 'Positions', value: String(internship.positions) },
    { icon: CalendarClock, label: 'Deadline', value: `${formatCalendarDate(internship.deadlineDate)} (end of day)` },
    {
      icon: Wallet,
      label: 'Compensation',
      value: internship.compensation
        ? `${internship.compensation.amount.toLocaleString('en')} ${internship.compensation.currency} ${LABELS.compensationPeriod[internship.compensation.period]}`
        : 'Not specified',
    },
  ];
  return (
    <article className="flex flex-col gap-8">
      <header className="flex items-start gap-4">
        <CompanyMark name={internship.company.name} logoUrl={internship.company.logoUrl} className="size-16 rounded-2xl text-xl" />
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {internship.company.name} · {LABELS.internshipType[internship.type]}
          </p>
          <Heading className="mt-1 text-2xl font-semibold tracking-tight text-balance sm:text-[34px] sm:leading-tight">{internship.title}</Heading>
          {internship.company.website ? (
            <a href={internship.company.website} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-flex items-center gap-1 text-[13px] text-primary hover:underline">
              <Globe className="size-3.5" /> Company website
            </a>
          ) : null}
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {facts.map(({ icon: Icon, label, value }) => (
          <div key={label} className="rounded-xl border bg-card p-4 shadow-soft">
            <dt className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="flex size-6 items-center justify-center rounded-md bg-accent text-accent-foreground">
                <Icon className="size-3.5" />
              </span>
              {label}
            </dt>
            <dd className="mt-1.5 text-sm font-medium">{value}</dd>
          </div>
        ))}
      </dl>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">About the role</h2>
        <div className="mt-3 whitespace-pre-line text-[15px] leading-relaxed">{internship.description}</div>
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Skills</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {internship.skills.map((s) => (
            <li key={s} className="rounded-lg border bg-card px-3 py-1.5 text-sm shadow-xs">
              {s}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Qualifications</h2>
        <ul className="mt-3 list-disc space-y-1.5 ps-5 text-[15px]">
          {internship.qualifications.map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
      </section>

      {internship.requirements ? (
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Requirements</h2>
          <div className="mt-3 whitespace-pre-line text-[15px] leading-relaxed">{internship.requirements}</div>
        </section>
      ) : null}

      {internship.links.length ? (
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">More information</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {internship.links.map((l) => (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
                  <ExternalLink className="size-3.5" /> {l.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}
