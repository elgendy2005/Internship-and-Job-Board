import type { ActivityItem, CareerOfficeStats, CareerOfficeView, InternshipView, Page } from '@ijb/shared';
import { ArrowRight, BadgeCheck, Clock3, Inbox, XCircle } from 'lucide-react';
import Link from 'next/link';
import { EmptyState, PageHeader, Section, StatCard } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { ReviewTable } from '@/features/review/pending-table';
import { ActivityList } from '@/components/app/activity';
import { api, load } from '@/lib/api/server';

export default async function CareerOfficeDashboard() {
  const [office, stats, pending, activity] = await Promise.all([
    load<CareerOfficeView | null>('/review/office'),
    load<CareerOfficeStats>('/review/stats'),
    load<Page<InternshipView>>('/review/pending'),
    api<ActivityItem[]>('/me/activity').catch(() => []),
  ]);
  return (
    <>
      <PageHeader
        eyebrow={office?.university}
        title={office?.name ?? 'Career Office'}
        description="Review internship postings submitted to your office before students can see them."
        actions={
          <Link href="/career-office/pending" className={buttonVariants({ variant: 'brand' })}>
            Review queue <ArrowRight className="rtl:rotate-180" />
          </Link>
        }
      />
      {office?.status === 'INACTIVE' ? (
        <div role="alert" className="mb-6 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          This office is inactive. You cannot make review decisions until the platform owner reactivates it.
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Pending review" value={stats.PENDING} href="/career-office/pending" accent icon={Clock3} />
        <StatCard label="Approved" value={stats.APPROVED} href="/career-office/history?status=APPROVED" icon={BadgeCheck} />
        <StatCard label="Rejected" value={stats.REJECTED} href="/career-office/history?status=REJECTED" icon={XCircle} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <Section title="Oldest pending postings" description="Reviewed first-in, first-out.">
        <div className="p-5">
          {pending.items.length ? (
            <ReviewTable items={pending.items.slice(0, 8)} hrefBase="/career-office/review" />
          ) : (
            <EmptyState icon={Inbox} title="Queue is clear" description="New postings submitted to your office will appear here." />
          )}
        </div>
      </Section>
      <Section title="Recent activity" description="Submissions and decisions for your office.">
        <ActivityList items={activity.slice(0, 6)} />
      </Section>
      </div>
    </>
  );
}
