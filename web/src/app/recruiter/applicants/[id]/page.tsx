import { isDomainError } from '@ijb/shared';
import { getCompanyApplication } from '@ijb/api/domain';
import { ExternalLink } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Badge, StatusBadge } from '@/components/app/badges';
import { DefinitionList, PageHeader, Section } from '@/components/app/page';
import { StatusPanel } from '@/features/applications/status-panel';
import { StatusStepper, StatusTimeline } from '@/features/applications/timeline';
import { getServiceContext } from '@/lib/session';
import { formatDateTime } from '@/lib/utils';

export default async function ApplicantDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const app = await getCompanyApplication(await getServiceContext(), id).catch((e) => {
    if (isDomainError(e) && e.code === 'NOT_FOUND') notFound();
    throw e;
  });
  return (
    <>
      <PageHeader
        back={{ href: `/recruiter/applicants?internship=${app.internship.id}`, label: 'Applicants' }}
        title={app.student?.name ?? 'Applicant'}
        description={`Applied to ${app.internship.title}`}
        actions={<StatusBadge status={app.status} className="h-7 px-3 text-[13px]" />}
      />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-6">
          <Section title="Application">
            <div className="flex flex-col gap-6 p-5">
              {app.status !== 'REJECTED' ? <StatusStepper status={app.status} /> : null}
              <DefinitionList
                items={[
                  { label: 'Student', value: app.student?.name },
                  { label: 'University', value: app.student?.university ? <Badge tone="accent">{app.student.university}</Badge> : 'Not verified' },
                  { label: 'Applied', value: formatDateTime(app.appliedAt) },
                  {
                    label: 'CV',
                    value: (
                      <a href={app.cvUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 break-all text-primary hover:underline" data-testid="cv-link">
                        Open CV <ExternalLink className="size-3.5" />
                      </a>
                    ),
                  },
                ]}
              />
            </div>
          </Section>
          <Section title="Status history">
            <div className="p-5">
              <StatusTimeline history={app.history} />
            </div>
          </Section>
        </div>
        <Section title="Update status" description="Applied → Shortlisted → Interview → Offer. Rejected is possible from any open status.">
          <div className="p-5">
            <StatusPanel applicationId={app.id} status={app.status} allowedNext={app.allowedNext} />
          </div>
        </Section>
      </div>
    </>
  );
}
