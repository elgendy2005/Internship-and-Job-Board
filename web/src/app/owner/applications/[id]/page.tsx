import { isDomainError } from '@ijb/shared';
import { getApplicationAsOwner } from '@ijb/api/domain';
import { notFound } from 'next/navigation';
import { StatusBadge } from '@/components/app/badges';
import { DefinitionList, PageHeader, Section } from '@/components/app/page';
import { StatusTimeline } from '@/features/applications/timeline';
import { getServiceContext } from '@/lib/session';
import { formatDateTime } from '@/lib/utils';

export default async function OwnerApplication({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await getApplicationAsOwner(await getServiceContext(), id).catch((e) => {
    if (isDomainError(e) && e.code === 'NOT_FOUND') notFound();
    throw e;
  });
  return (
    <>
      <PageHeader back={{ href: '/owner/applications', label: 'Applications' }} title={`${a.student?.name} → ${a.internship.title}`} description={a.company.name} actions={<StatusBadge status={a.status} />} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Application">
          <div className="p-5">
            <DefinitionList
              items={[
                { label: 'Student', value: a.student?.name },
                { label: 'Email', value: a.student?.email ?? '—' },
                { label: 'Applied', value: formatDateTime(a.appliedAt) },
                { label: 'CV', value: <a className="break-all text-primary hover:underline" href={a.cvUrl} target="_blank" rel="noopener noreferrer nofollow">{a.cvUrl}</a> },
              ]}
            />
          </div>
        </Section>
        <Section title="Status transitions">
          <div className="p-5">
            <StatusTimeline history={a.history} />
          </div>
        </Section>
      </div>
    </>
  );
}
