import { getCareerOfficeStats, getOwnCareerOffice, listPendingInternships } from '@ijb/api/domain';
import { ArrowRight, Inbox } from 'lucide-react';
import Link from 'next/link';
import { EmptyState, PageHeader, Section, StatCard } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { ReviewTable } from '@/features/review/pending-table';
import { getServiceContext } from '@/lib/session';

export default async function CareerOfficeDashboard() {
  const ctx = await getServiceContext();
  const [office, stats, pending] = await Promise.all([getOwnCareerOffice(ctx), getCareerOfficeStats(ctx), listPendingInternships(ctx)]);
  return (
    <>
      <PageHeader
        eyebrow={office?.university}
        title={office?.name ?? 'Career Office'}
        description="Review internship postings submitted to your office before students can see them."
        actions={
          <Link href="/career-office/pending" className={buttonVariants()}>
            Review queue <ArrowRight className="rtl:rotate-180" />
          </Link>
        }
      />
      {office?.status === 'INACTIVE' ? (
        <div role="alert" className="mb-6 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          This office is inactive. You cannot make review decisions until the platform owner reactivates it.
        </div>
      ) : null}
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Pending review" value={stats.PENDING} href="/career-office/pending" accent />
        <StatCard label="Approved" value={stats.APPROVED} href="/career-office/history?status=APPROVED" />
        <StatCard label="Rejected" value={stats.REJECTED} href="/career-office/history?status=REJECTED" />
      </div>
      <Section title="Oldest pending postings" description="Reviewed first-in, first-out." className="mt-6">
        <div className="p-5">
          {pending.items.length ? (
            <ReviewTable items={pending.items.slice(0, 8)} hrefBase="/career-office/review" />
          ) : (
            <EmptyState icon={Inbox} title="Queue is clear" description="New postings submitted to your office will appear here." />
          )}
        </div>
      </Section>
    </>
  );
}
