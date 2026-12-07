import { isDomainError } from '@ijb/shared';
import { getCompanyDetail } from '@ijb/api/domain';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, StatusBadge } from '@/components/app/badges';
import { PageHeader, Section } from '@/components/app/page';
import { EmailAllowlist } from '@/features/owner/email-allowlist';
import { OrgForm } from '@/features/owner/org-forms';
import { OrgStatusToggle } from '@/features/owner/status-toggle';
import { getServiceContext } from '@/lib/session';
import { formatCalendarDate, formatDate } from '@/lib/utils';

export default async function CompanyDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getCompanyDetail(await getServiceContext(), id).catch((e) => {
    if (isDomainError(e) && e.code === 'NOT_FOUND') notFound();
    throw e;
  });
  const c = d.company;
  return (
    <>
      <PageHeader
        back={{ href: '/owner/companies', label: 'Companies' }}
        title={
          <span className="inline-flex items-center gap-3">
            {c.name} {c.status === 'ACTIVE' ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Suspended</Badge>}
          </span>
        }
        description={`${c.industry} · registered ${formatDate(c.createdAt)} · ${d.applicationCount} applications received`}
        actions={<OrgStatusToggle kind="company" id={c.id} status={c.status} />}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Authorized recruiter emails" description="Users who sign in with these verified emails become recruiters for this company.">
          <div className="p-5">
            <EmailAllowlist kind="company" orgId={c.id} entries={d.authorizedEmails} />
          </div>
        </Section>
        <Section title="Company details">
          <div className="p-5">
            <OrgForm
              kind="company"
              id={c.id}
              initial={{ name: c.name, industry: c.industry, website: c.website ?? '', logoUrl: c.logoUrl ?? '', contactEmail: c.contactEmail, contactPhone: c.contactPhone ?? '', description: c.description }}
            />
          </div>
        </Section>
        <Section title={`Recruiters (${d.recruiters.length})`}>
          {d.recruiters.length ? (
            <ul className="divide-y">
              {d.recruiters.map((r) => (
                <li key={r.id} className="flex items-center justify-between px-5 py-3">
                  <Link href={`/owner/users/${r.id}`} className="min-w-0">
                    <p className="truncate text-sm font-medium hover:text-primary">{r.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                  </Link>
                  <span className="text-xs text-muted-foreground">last sign-in {formatDate(r.lastLoginAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-sm text-muted-foreground">No recruiter has signed in yet.</p>
          )}
        </Section>
        <Section title={`Postings (${d.internships.length})`}>
          {d.internships.length ? (
            <ul className="divide-y">
              {d.internships.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <Link href={`/owner/internships/${i.id}`} className="min-w-0">
                    <p className="truncate text-sm font-medium hover:text-primary">{i.title}</p>
                    <p className="text-xs text-muted-foreground">
                      Deadline {formatCalendarDate(i.deadlineDate)} · {i.applicationCount} applicants
                    </p>
                  </Link>
                  <StatusBadge status={i.status as 'PENDING'} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-5 text-sm text-muted-foreground">No postings yet.</p>
          )}
        </Section>
      </div>
    </>
  );
}
