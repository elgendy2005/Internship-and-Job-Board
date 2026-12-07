import { APPLICATION_STATUSES, LABELS } from '@ijb/shared';
import { listFeaturedInternships, listMyApplications } from '@ijb/api/domain';
import { ArrowRight, Search } from 'lucide-react';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { EmptyState, PageHeader, Section, StatCard } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { InternshipCard } from '@/features/internships/internship-card';
import { getServiceContext } from '@/lib/session';
import { formatDate } from '@/lib/utils';

export default async function StudentDashboard() {
  const ctx = await getServiceContext();
  const [apps, featured] = await Promise.all([listMyApplications(ctx), listFeaturedInternships(3, ctx.now)]);
  const active = apps.counts.APPLIED + apps.counts.SHORTLISTED + apps.counts.INTERVIEW;
  return (
    <>
      <PageHeader
        eyebrow="Student"
        title={`Welcome back, ${ctx.actor!.name.split(' ')[0]}`}
        description="Follow every application in one place and find your next opportunity."
        actions={
          <Link href="/internships" className={buttonVariants()}>
            <Search /> Browse internships
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Applications" value={apps.total} href="/student/applications" />
        <StatCard label="In progress" value={active} accent />
        <StatCard label="Interviews" value={apps.counts.INTERVIEW} href="/student/applications?status=INTERVIEW" />
        <StatCard label="Offers" value={apps.counts.OFFER} href="/student/applications?status=OFFER" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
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
                  <Link href={`/student/applications/${a.id}`} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-secondary/40">
                    <div className="min-w-0">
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
        <Section title="Status breakdown">
          <ul className="flex flex-col gap-3 p-5">
            {APPLICATION_STATUSES.map((s) => (
              <li key={s} className="flex items-center justify-between text-sm">
                <StatusBadge status={s} />
                <span className="font-medium tabular">{apps.counts[s]}</span>
              </li>
            ))}
          </ul>
          <p className="border-t px-5 py-3 text-xs text-muted-foreground">
            {LABELS.applicationStatus.OFFER} and {LABELS.applicationStatus.REJECTED} are final decisions.
          </p>
        </Section>
      </div>

      {featured.length ? (
        <div className="mt-8">
          <h2 className="mb-4 text-[15px] font-semibold">New opportunities</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {featured.map((i) => (
              <InternshipCard key={i.id} internship={i} />
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
