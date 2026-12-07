import { isDomainError } from '@ijb/shared';
import { getCompanyInternship } from '@ijb/api/domain';
import { Pencil, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StatusBadge } from '@/components/app/badges';
import { PageHeader, Section } from '@/components/app/page';
import { buttonVariants } from '@/components/ui/button';
import { InternshipDetails } from '@/features/internships/internship-details';
import { OpenToggle } from '@/features/internships/open-toggle';
import { ReviewHistory } from '@/features/internships/review-history';
import { getServiceContext } from '@/lib/session';

export default async function RecruiterInternship({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const internship = await getCompanyInternship(await getServiceContext(), id).catch((e) => {
    if (isDomainError(e) && e.code === 'NOT_FOUND') notFound();
    throw e;
  });
  return (
    <>
      <PageHeader
        back={{ href: '/recruiter/internships', label: 'Internships' }}
        title={<span className="inline-flex flex-wrap items-center gap-3">{internship.title} <StatusBadge status={internship.status} /></span>}
        description={internship.careerOffice ? `Reviewed by ${internship.careerOffice.name}` : undefined}
        actions={
          <>
            <Link href={`/recruiter/applicants?internship=${internship.id}`} className={buttonVariants({ variant: 'outline' })}>
              <UsersRound /> Applicants ({internship.applicationCount})
            </Link>
            {internship.status === 'APPROVED' ? <OpenToggle internshipId={internship.id} isOpen={internship.isOpen} /> : null}
            <Link href={`/recruiter/internships/${internship.id}/edit`} className={buttonVariants()}>
              <Pencil /> Edit
            </Link>
          </>
        }
      />
      {internship.status === 'REJECTED' && internship.rejectionReason ? (
        <div role="note" className="mb-6 rounded-xl border border-status-rejected/30 bg-[color-mix(in_oklch,var(--status-rejected)_6%,white)] p-4">
          <p className="text-sm font-medium">The Career Office rejected this posting</p>
          <p className="mt-1 text-sm">{internship.rejectionReason}</p>
          <p className="mt-2 text-xs text-muted-foreground">Edit the posting to address the feedback. Saving sends it back for review.</p>
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="rounded-xl border bg-card p-5 sm:p-8">
          <InternshipDetails internship={internship} headingLevel="h2" />
        </div>
        <Section title="Review history">
          <div className="p-5">
            <ReviewHistory events={internship.reviewHistory ?? []} />
          </div>
        </Section>
      </div>
    </>
  );
}
