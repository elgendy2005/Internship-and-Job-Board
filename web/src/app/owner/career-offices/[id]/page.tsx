import { isDomainError } from '@ijb/shared';
import { getCareerOfficeDetail } from '@ijb/api/domain';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/app/badges';
import { PageHeader, Section, StatCard } from '@/components/app/page';
import { EmailAllowlist } from '@/features/owner/email-allowlist';
import { OrgForm } from '@/features/owner/org-forms';
import { OrgStatusToggle } from '@/features/owner/status-toggle';
import { getServiceContext } from '@/lib/session';

export default async function CareerOfficeDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getCareerOfficeDetail(await getServiceContext(), id).catch((e) => {
    if (isDomainError(e) && e.code === 'NOT_FOUND') notFound();
    throw e;
  });
  const o = d.office;
  return (
    <>
      <PageHeader
        back={{ href: '/owner/career-offices', label: 'Career offices' }}
        title={
          <span className="inline-flex items-center gap-3">
            {o.name} {o.status === 'ACTIVE' ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Inactive</Badge>}
          </span>
        }
        description={o.university}
        actions={<OrgStatusToggle kind="office" id={o.id} status={o.status} />}
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <StatCard label="Pending" value={d.postingCounts.PENDING ?? 0} />
        <StatCard label="Approved" value={d.postingCounts.APPROVED ?? 0} />
        <StatCard label="Rejected" value={d.postingCounts.REJECTED ?? 0} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Administrators" description="Each administrator manages only this office's review queue.">
          <div className="p-5">
            <EmailAllowlist kind="office" orgId={o.id} entries={d.adminEmails} />
          </div>
        </Section>
        <Section title="Office details">
          <div className="p-5">
            <OrgForm kind="office" id={o.id} initial={{ name: o.name, university: o.university, contactEmail: o.contactEmail, description: o.description }} />
          </div>
        </Section>
      </div>
    </>
  );
}
