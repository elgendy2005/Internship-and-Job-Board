import type { ApplicationView, InternshipView, OwnCompany, Page, RecruiterStats } from '@ijb/shared';
import { ArrowRight, BadgeCheck, Clock3, Inbox, PlusCircle, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { EmptyState, PageHeader, Section, StatCard } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { Avatar } from '@/components/ui/misc';
import { PostingStatusDonut, TrendChart } from '@/features/owner/charts';
import { load } from '@/lib/api/server';
import { relativeTime } from '@/lib/utils';

export default async function RecruiterDashboard() {
  const [{ company }, stats, recent, rejected] = await Promise.all([
    load<OwnCompany>('/recruiter/company'),
    load<RecruiterStats>('/recruiter/stats'),
    load<Page<ApplicationView>>('/recruiter/applications'),
    load<Page<InternshipView>>('/recruiter/internships', { query: { status: 'REJECTED' } }),
  ]);
  const totalApps = Object.values(stats.applicationsByStatus).reduce((a, b) => a + b, 0);
  const last7 = stats.trend.slice(-7).reduce((a, d) => a + d.applications, 0);
  const prev7 = stats.trend.slice(-14, -7).reduce((a, d) => a + d.applications, 0);
  return (
    <>
      <PageHeader
        eyebrow={company.name}
        title="Recruitment overview"
        description={company.status === 'ACTIVE' ? 'Your postings, their approval status, and your latest applicants.' : 'Your company access is currently suspended by the platform owner.'}
        actions={
          <Link href="/recruiter/internships/new" className={buttonVariants({ variant: 'brand' })}>
            <PlusCircle /> New internship
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label="Approved postings" value={stats.internshipsByStatus.APPROVED} href="/recruiter/internships?status=APPROVED" icon={BadgeCheck} />
        <StatCard label="Awaiting review" value={stats.internshipsByStatus.PENDING} href="/recruiter/internships?status=PENDING" icon={Clock3} />
        <StatCard
          label="Applicants"
          value={totalApps}
          href="/recruiter/applicants"
          accent
          icon={UsersRound}
          trend={stats.trend.map((d) => d.applications)}
          delta={last7 - prev7}
          hint="vs. previous 7 days"
        />
        <StatCard label="New (applied)" value={stats.applicationsByStatus.APPLIED} href="/recruiter/applicants?status=APPLIED" icon={Inbox} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Section title="Applications received" description="Per day, last 30 days">
          <div className="p-4">
            <TrendChart data={stats.trend} series={[{ key: 'applications', label: 'Applications', color: 'var(--chart-1)' }]} label="Applications received per day" height="h-56" />
          </div>
        </Section>
        <Section title="Postings by status">
          <div className="p-5">
            <PostingStatusDonut data={stats.internshipsByStatus} />
          </div>
        </Section>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Section
          title="Latest applicants"
          actions={
            <Link href="/recruiter/applicants" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              All applicants <ArrowRight className="rtl:rotate-180" />
            </Link>
          }
        >
          {recent.items.length ? (
            <ul className="divide-y">
              {recent.items.slice(0, 7).map((a) => (
                <li key={a.id}>
                  <Link href={`/recruiter/applicants/${a.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-secondary/50">
                    <Avatar name={a.student?.name ?? '?'} className="size-9" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{a.student?.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {a.internship.title} · {relativeTime(a.appliedAt)}
                      </p>
                    </div>
                    <StatusBadge status={a.status} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-5">
              <EmptyState title="No applicants yet" description="Applicants appear here once a posting is approved and students apply." />
            </div>
          )}
        </Section>
        <Section title="Needs your attention" description="Postings the Career Office sent back with a reason.">
          {rejected.items.length ? (
            <ul className="divide-y">
              {rejected.items.slice(0, 5).map((i) => (
                <li key={i.id} className="px-5 py-3.5">
                  <Link href={`/recruiter/internships/${i.id}`} className="text-sm font-medium hover:text-primary">
                    {i.title}
                  </Link>
                  <p className="mt-1 line-clamp-2 rounded-lg bg-status-rejected/8 px-2.5 py-1.5 text-xs text-muted-foreground">{i.rejectionReason}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-sm text-muted-foreground">Nothing to fix right now.</p>
          )}
        </Section>
      </div>
    </>
  );
}
