import { getOwnCompany, getRecruiterStats, listCompanyApplications, listCompanyInternships } from '@ijb/api/domain';
import { ArrowRight, PlusCircle } from 'lucide-react';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { EmptyState, PageHeader, Section, StatCard } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { getServiceContext } from '@/lib/session';
import { relativeTime } from '@/lib/utils';

export default async function RecruiterDashboard() {
  const ctx = await getServiceContext();
  const [{ company }, stats, recent, rejected] = await Promise.all([
    getOwnCompany(ctx),
    getRecruiterStats(ctx),
    listCompanyApplications(ctx, { page: 1 }),
    listCompanyInternships(ctx, { status: 'REJECTED' }),
  ]);
  const totalApps = Object.values(stats.applicationsByStatus).reduce((a, b) => a + b, 0);
  return (
    <>
      <PageHeader
        eyebrow={company.name}
        title="Recruitment overview"
        description={company.status === 'ACTIVE' ? 'Your postings, their approval status, and your latest applicants.' : 'Your company access is currently suspended by the platform owner.'}
        actions={
          <Link href="/recruiter/internships/new" className={buttonVariants()}>
            <PlusCircle /> New internship
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Approved postings" value={stats.internshipsByStatus.APPROVED} href="/recruiter/internships?status=APPROVED" />
        <StatCard label="Awaiting review" value={stats.internshipsByStatus.PENDING} href="/recruiter/internships?status=PENDING" />
        <StatCard label="Applicants" value={totalApps} href="/recruiter/applicants" accent />
        <StatCard label="New (applied)" value={stats.applicationsByStatus.APPLIED} href="/recruiter/applicants?status=APPLIED" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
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
                  <Link href={`/recruiter/applicants/${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-secondary/40">
                    <div className="min-w-0">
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
                <li key={i.id} className="px-5 py-3">
                  <Link href={`/recruiter/internships/${i.id}`} className="text-sm font-medium hover:text-primary">
                    {i.title}
                  </Link>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{i.rejectionReason}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-sm text-muted-foreground">Nothing to fix. 🎯</p>
          )}
        </Section>
      </div>
    </>
  );
}
