import type { ApplicationView } from '@ijb/shared';
import { StatusBadge } from '@/components/app/badges';
import { DefinitionList, PageHeader, Section } from '@/components/app/page';
import { StatusTimeline } from '@/features/applications/timeline';
import { load } from '@/lib/api/server';
import { formatDateTime } from '@/lib/utils';

export default async function OwnerApplication({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await load<ApplicationView>(`/owner/applications/${encodeURIComponent(id)}`);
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
