import type { InternshipView } from '@ijb/shared';
import Link from 'next/link';
import { StatusBadge } from '@/components/app/badges';
import { PageHeader, Section } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { InternshipDetails } from '@/features/internships/internship-details';
import { ReviewHistory } from '@/features/internships/review-history';
import { load } from '@/lib/api/server';

export default async function OwnerInternship({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const i = await load<InternshipView>(`/owner/internships/${encodeURIComponent(id)}`);
  return (
    <>
      <PageHeader
        back={{ href: '/owner/internships', label: 'Internships' }}
        title={i.title}
        description={`${i.company.name} · reviewed by ${i.careerOffice?.name ?? '—'}`}
        actions={
          <>
            <StatusBadge status={i.status} className="h-7 px-3 text-[13px]" />
            {i.status === 'PENDING' ? (
              <Link href={`/owner/review/${i.id}`} className={buttonVariants()}>
                Review now
              </Link>
            ) : null}
            <Link href={`/owner/applications?internship=${i.id}`} className={buttonVariants({ variant: 'outline' })}>
              Applications ({i.applicationCount})
            </Link>
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="rounded-2xl border bg-card p-5 shadow-soft sm:p-8">
          <InternshipDetails internship={i} headingLevel="h2" />
        </div>
        <Section title="Posting history">
          <div className="p-5">
            <ReviewHistory events={i.reviewHistory ?? []} />
          </div>
        </Section>
      </div>
    </>
  );
}
