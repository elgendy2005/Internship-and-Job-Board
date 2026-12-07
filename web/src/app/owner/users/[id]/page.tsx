import { isDomainError, LABELS } from '@ijb/shared';
import { getUserDetail, listActiveCareerOffices, listCompanyOptions } from '@ijb/api/domain';
import { notFound } from 'next/navigation';
import { Badge, RoleBadge } from '@/components/app/badges';
import { DefinitionList, PageHeader, Section } from '@/components/app/page';
import { Avatar } from '@/components/ui/misc';
import { UserRoleForm, UserStatusControl } from '@/features/owner/user-controls';
import { getServiceContext } from '@/lib/session';
import { formatDate, formatDateTime } from '@/lib/utils';

const SOURCE: Record<string, string> = {
  DEFAULT: 'Default (student)',
  BOOTSTRAP: 'Initial owner bootstrap',
  EMAIL_AUTHORIZATION: 'Authorized email (allowlist)',
  ADMIN_GRANT: 'Granted by an owner',
};

export default async function UserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getServiceContext();
  const [detail, companies, offices] = await Promise.all([
    getUserDetail(ctx, id).catch((e) => {
      if (isDomainError(e) && e.code === 'NOT_FOUND') notFound();
      throw e;
    }),
    listCompanyOptions(ctx),
    listActiveCareerOffices(),
  ]);
  const u = detail.user;
  const isSelf = ctx.actor?.id === u.id;
  return (
    <>
      <PageHeader
        back={{ href: '/owner/users', label: 'Users' }}
        title={
          <span className="flex items-center gap-3">
            <Avatar name={u.name} src={u.image} className="size-10" /> {u.name}
          </span>
        }
        description={u.email}
        actions={<UserStatusControl userId={u.id} status={u.status} disabled={isSelf || u.role === 'OWNER'} />}
      />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-6">
          <Section title="Account">
            <div className="p-5">
              <DefinitionList
                items={[
                  { label: 'Role', value: <RoleBadge role={u.role} /> },
                  { label: 'Role source', value: SOURCE[u.roleSource] ?? u.roleSource },
                  { label: 'Status', value: u.status === 'ACTIVE' ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Suspended</Badge> },
                  { label: 'Email', value: u.emailVerified ? <Badge tone="success">Verified by Google</Badge> : <Badge tone="warn">Unverified</Badge> },
                  { label: 'Organization', value: u.company?.name ?? u.careerOffice?.name ?? '—' },
                  { label: 'University', value: u.university ?? '—' },
                  { label: 'Registered', value: formatDate(u.createdAt) },
                  { label: 'Last sign-in', value: formatDateTime(u.lastLoginAt) },
                  { label: 'Sign-in methods', value: detail.accounts.map((a) => a.provider).join(', ') || '—' },
                  { label: 'Applications', value: detail.applicationCount },
                ]}
              />
            </div>
          </Section>
          <Section title="Activity" description="Recent audit events by or about this user.">
            {detail.activity.length ? (
              <ul className="divide-y">
                {detail.activity.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-4 px-5 py-2.5 text-sm">
                    <span className="min-w-0 truncate">{a.summary}</span>
                    <time className="shrink-0 text-xs text-muted-foreground">{formatDateTime(a.at)}</time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-sm text-muted-foreground">No activity recorded.</p>
            )}
          </Section>
        </div>
        <Section title="Change role" description={isSelf ? 'You cannot change your own role.' : `Currently ${LABELS.role[u.role]}.`}>
          <div className="p-5">
            <UserRoleForm userId={u.id} role={u.role} companyId={u.company?.id ?? null} careerOfficeId={u.careerOffice?.id ?? null} companies={companies} offices={offices} disabled={isSelf} />
          </div>
        </Section>
      </div>
    </>
  );
}
