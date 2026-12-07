import { isDomainError } from '@ijb/shared';
import { getInternshipForReview } from '@ijb/api/domain';
import { notFound } from 'next/navigation';
import { StatusBadge } from '@/components/app/badges';
import { PageHeader, Section } from '@/components/app/page';
import { InternshipDetails } from '@/features/internships/internship-details';
import { ReviewHistory } from '@/features/internships/review-history';
import { getServiceContext } from '@/lib/session';
import { ReviewPanel } from './review-panel';

/** Shared by the Career Office and the Owner. The service scopes Career Office admins to their own office. */
export async function ReviewPage({ id, backHref }: { id: string; backHref: string }) {
  const internship = await getInternshipForReview(await getServiceContext(), id).catch((e) => {
    if (isDomainError(e) && e.code === 'NOT_FOUND') notFound();
    throw e;
  });
  return (
    <>
      <PageHeader
        back={{ href: backHref, label: 'Review queue' }}
        eyebrow={internship.careerOffice?.name}
        title={internship.title}
        description={`Submitted by ${internship.company.name}`}
        actions={<StatusBadge status={internship.status} className="h-7 px-3 text-[13px]" />}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="rounded-xl border bg-card p-5 sm:p-8">
          <InternshipDetails internship={internship} headingLevel="h2" />
        </div>
        <div className="flex flex-col gap-6 lg:sticky lg:top-20 lg:self-start">
          <Section title="Decision">
            <div className="p-5">
              {internship.status === 'PENDING' ? (
                <ReviewPanel internshipId={internship.id} backHref={backHref} />
              ) : (
                <p className="text-sm text-muted-foreground">This posting has already been {internship.status.toLowerCase()}.</p>
              )}
            </div>
          </Section>
          <Section title="History">
            <div className="p-5">
              <ReviewHistory events={internship.reviewHistory ?? []} />
            </div>
          </Section>
        </div>
      </div>
    </>
  );
}
