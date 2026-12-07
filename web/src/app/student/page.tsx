import { APPLICATION_STATUSES, LABELS, type ActivityItem, type InternshipView, type MyApplicationsPage, type StudentStats } from '@ijb/shared';
import { ArrowRight, Bookmark, BriefcaseBusiness, CalendarCheck2, PartyPopper, Search } from 'lucide-react';
import Link from 'next/link';
import { ActivityList } from '@/components/app/activity';
import { StatusBadge } from '@/components/app/badges';
import { EmptyState, PageHeader, Section, StatCard } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { Monogram } from '@/components/ui/misc';
import { InternshipCard } from '@/features/internships/internship-card';
import { api, load, requireRole } from '@/lib/api/server';
import { formatDate } from '@/lib/utils';

export default async function StudentDashboard() {
  const actor = await requireRole(['STUDENT'], '/student');
  const [apps, stats, featured, activity] = await Promise.all([
    load<MyApplicationsPage>('/me/applications'),
    load<StudentStats>('/me/stats'),
    api<InternshipView[]>('/internships/featured', { query: { limit: 3 } }).catch(() => []),
    api<ActivityItem[]>('/me/activity').catch(() => []),
  ]);
  const active = apps.counts.APPLIED + apps.counts.SHORTLISTED + apps.counts.INTERVIEW;
  const total = Math.max(1, apps.total);
  return (
    <>
      <PageHeader
        eyebrow="Student"
        title={`Welcome back, ${actor.name.split(' ')[0]}`}
        description="Follow every application in one place and find your next opportunity."
        actions={
          <Link href="/internships" className={buttonVariants({ variant: 'brand' })}>
            <Search /> Browse internships
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Applications" value={apps.total} href="/student/applications" icon={BriefcaseBusiness} />
        <StatCard label="In progress" value={active} accent icon={CalendarCheck2} hint="awaiting a decision" />
        <StatCard label="Offers" value={apps.counts.OFFER} href="/student/applications?status=OFFER" icon={PartyPopper} />
        <StatCard label="Saved" value={stats.saved} href="/student/saved" icon={Bookmark} />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Section
          title="Recent applications"
          actions={
            <Link href="/student/applications" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              View all <ArrowRight className="rtl:rotate-180" />
            </Link>
          }
        >
          {apps.items.length ? (
            <ul className="divide-y">
              {apps.items.slice(0, 6).map((a) => (
                <li key={a.id}>
                  <Link href={`/student/applications/${a.id}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-secondary/50">
                    <Monogram name={a.company.name} className="size-9 rounded-lg text-sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{a.internship.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {a.company.name} · applied {formatDate(a.appliedAt)}
                      </p>
                    </div>
                    <StatusBadge status={a.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState title="No applications yet" description="When you apply to an internship it shows up here with its live status." />
            </div>
          )}
        </Section>
        <div className="flex flex-col gap-6">
          <Section title="Pipeline">
            <div className="flex flex-col gap-3.5 p-5">
              {APPLICATION_STATUSES.map((s) => (
                <div key={s} className="flex items-center gap-3 text-sm">
                  <div className="w-28 shrink-0">
                    <StatusBadge status={s} />
                  </div>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(apps.counts[s] / total) * 100}%` }} />
                  </div>
                  <span className="w-6 text-end font-medium tabular">{apps.counts[s]}</span>
                </div>
              ))}
              <p className="mt-1 text-xs text-muted-foreground">
                {LABELS.applicationStatus.OFFER} and {LABELS.applicationStatus.REJECTED} are final decisions.
              </p>
            </div>
          </Section>
          <Section title="Recent activity">
            <ActivityList items={activity.slice(0, 5)} />
          </Section>
        </div>
      </div>

      {featured.length ? (
        <div className="mt-10">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-lg font-semibold tracking-tight">New opportunities</h2>
            <Link href="/internships" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              See all <ArrowRight className="rtl:rotate-180" />
            </Link>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {featured.map((i) => (
              <InternshipCard key={i.id} internship={i} />
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
