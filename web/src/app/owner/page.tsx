import { INTERNSHIP_STATUSES } from '@ijb/shared';
import { getPlatformOverview } from '@ijb/api/domain';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { PageHeader, Section, StatCard } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { ApplicationsByStatusChart, TrendChart } from '@/features/owner/charts';
import { getServiceContext } from '@/lib/session';
import { relativeTime } from '@/lib/utils';

export default async function OwnerOverview() {
  const o = await getPlatformOverview(await getServiceContext());
  const t = o.totals;
  return (
    <>
      <PageHeader eyebrow="Owner" title="Platform overview" description="Live figures computed from the database." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-testid="owner-kpis">
        <StatCard label="Registered users" value={t.users} href="/owner/users" />
        <StatCard label="Students" value={t.students} href="/owner/users?role=STUDENT" />
        <StatCard label="Companies" value={t.companies} hint={`${t.activeCompanies} active`} href="/owner/companies" />
        <StatCard label="Career offices" value={t.careerOffices} href="/owner/career-offices" />
        <StatCard label="Internships" value={t.internships} href="/owner/internships" />
        <StatCard label="Applications" value={t.applications} href="/owner/applications" />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {INTERNSHIP_STATUSES.map((s) => (
          <Link key={s} href={s === 'PENDING' ? '/owner/review' : `/owner/internships?status=${s}`} className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 hover:border-foreground/20">
            <StatusBadge status={s} />
            <span className="text-xl font-semibold tabular">{o.internshipsByStatus[s]}</span>
          </Link>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Section title="Registrations and applications" description="Per day, last 30 days">
          <div className="p-4">
            <TrendChart data={o.trend} />
          </div>
        </Section>
        <Section title="Applications by status">
          <div className="p-4">
            <ApplicationsByStatusChart data={o.applicationsByStatus} />
          </div>
        </Section>
      </div>
      <Section
        title="Recent activity"
        className="mt-6"
        actions={
          <Link href="/owner/audit" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            Audit log <ArrowRight className="rtl:rotate-180" />
          </Link>
        }
      >
        {o.recentActivity.length ? (
          <ul className="divide-y">
            {o.recentActivity.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate">{a.summary}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {a.actorEmail} · <span className="font-mono">{a.action}</span>
                  </p>
                </div>
                <time className="shrink-0 text-xs text-muted-foreground" dateTime={a.at}>
                  {relativeTime(a.at)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-sm text-muted-foreground">No activity yet.</p>
        )}
      </Section>
    </>
  );
}
