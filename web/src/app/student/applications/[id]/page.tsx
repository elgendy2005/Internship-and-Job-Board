import { isDomainError } from '@ijb/shared';
import { getMyApplication } from '@ijb/api/domain';
import { ExternalLink } from 'lucide-react';
import { notFound } from 'next/navigation';
import { StatusBadge } from '@/components/app/badges';
import { DefinitionList, PageHeader, Section } from '@/components/app/page';
import { StatusStepper, StatusTimeline } from '@/features/applications/timeline';
import { getServiceContext } from '@/lib/session';
import { formatCalendarDate, formatDateTime } from '@/lib/utils';

export default async function ApplicationDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getServiceContext();
  const app = await getMyApplication(ctx, id).catch((e) => {
    if (isDomainError(e) && e.code === 'NOT_FOUND') notFound();
    throw e;
  });
  return (
    <>
      <PageHeader
        back={{ href: '/student/applications', label: 'My applications' }}
        title={app.internship.title}
        description={app.company.name}
        actions={<StatusBadge status={app.status} className="h-7 px-3 text-[13px]" />}
      />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-6">
          <Section title="Progress">
            <div className="p-5">
              {app.status === 'REJECTED' ? (
                <p className="text-sm text-muted-foreground">This application was not successful. That is a final decision.</p>
              ) : (
                <StatusStepper status={app.status} />
              )}
              {app.latestNote ? (
                <div className="mt-5 rounded-lg border bg-secondary/50 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Latest message from the recruiter</p>
                  <p className="mt-1.5 text-sm">{app.latestNote}</p>
                </div>
              ) : null}
            </div>
          </Section>
          <Section title="Status history">
            <div className="p-5" data-testid="status-history">
              <StatusTimeline history={app.history} viewer="student" />
            </div>
          </Section>
        </div>
        <Section title="Details">
          <div className="p-5">
            <DefinitionList
              items={[
                { label: 'Submitted', value: formatDateTime(app.appliedAt) },
                { label: 'Last update', value: formatDateTime(app.updatedAt) },
                { label: 'Location', value: app.internship.location || '—' },
                { label: 'Deadline', value: app.internship.deadlineDate ? formatCalendarDate(app.internship.deadlineDate) : '—' },
                {
                  label: 'CV link',
                  value: (
                    <a href={app.cvUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 break-all text-primary hover:underline">
                      Open CV <ExternalLink className="size-3.5" />
                    </a>
                  ),
                },
              ]}
            />
            {app.internship.id ? (
              <a href={`/internships/${app.internship.id}`} className="mt-5 inline-block text-sm text-primary hover:underline">
                View the internship posting →
              </a>
            ) : null}
          </div>
        </Section>
      </div>
    </>
  );
}
