import { INTERNSHIP_STATUSES, type PlatformOverview } from '@ijb/shared';
import { ArrowRight, Briefcase, Building2, FileClock, GraduationCap, Users, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { PageHeader, Section, StatCard } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { ApplicationsByStatusChart, PostingStatusDonut, TrendChart } from '@/features/owner/charts';
import { load } from '@/lib/api/server';
import { relativeTime } from '@/lib/utils';

export default async function OwnerOverview() {
  const o = await load<PlatformOverview>('/owner/overview');
  const t = o.totals;
  const sum = (k: 'registrations' | 'applications', from: number, to?: number) => o.trend.slice(from, to).reduce((a, d) => a + d[k], 0);
  return (
    <>
      <PageHeader
        eyebrow="Owner"
        title="Platform overview"
        description="Live figures computed from the database by the API."
        actions={
          <a href="/api/owner/applications?format=csv" className={buttonVariants({ variant: 'outline' })}>
            Export applications (CSV)
          </a>
        }
      />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6" data-testid="owner-kpis">
        <StatCard
          label="Registered users"
          value={t.users}
          href="/owner/users"
          icon={Users}
          accent
          trend={o.trend.map((d) => d.registrations)}
          delta={sum('registrations', -7) - sum('registrations', -14, -7)}
        />
        <StatCard label="Students" value={t.students} href="/owner/users?role=STUDENT" icon={UsersRound} />
        <StatCard label="Companies" value={t.companies} hint={`${t.activeCompanies} active`} href="/owner/companies" icon={Building2} />
        <StatCard label="Career offices" value={t.careerOffices} href="/owner/career-offices" icon={GraduationCap} />
        <StatCard label="Internships" value={t.internships} href="/owner/internships" icon={Briefcase} />
        <StatCard
          label="Applications"
          value={t.applications}
          href="/owner/applications"
          icon={FileClock}
          trend={o.trend.map((d) => d.applications)}
          delta={sum('applications', -7) - sum('applications', -14, -7)}
        />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {INTERNSHIP_STATUSES.map((s) => (
          <Link
            key={s}
            href={s === 'PENDING' ? '/owner/review' : `/owner/internships?status=${s}`}
            className="flex items-center justify-between rounded-2xl border bg-card px-5 py-4 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift"
          >
            <StatusBadge status={s} />
            <span className="text-2xl font-semibold tabular">{o.internshipsByStatus[s]}</span>
          </Link>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Section title="Registrations and applications" description="Per day, last 30 days">
          <div className="p-4">
            <TrendChart data={o.trend} />
          </div>
        </Section>
        <Section title="Postings by status">
          <div className="p-5">
            <PostingStatusDonut data={o.internshipsByStatus} />
          </div>
        </Section>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Section title="Applications by status">
          <div className="p-4">
            <ApplicationsByStatusChart data={o.applicationsByStatus} />
          </div>
        </Section>
        <Section
          title="Recent activity"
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
                      {a.actorEmail} · <span className="font-mono text-[11px]">{a.action}</span>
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
      </div>
    </>
  );
}
