import { getOwnCompany } from '@ijb/api/domain';
import type { Metadata } from 'next';
import { Badge } from '@/components/app/badges';
import { DefinitionList, PageHeader, Section } from '@/components/app/page';
import { CompanyMark } from '@/features/internships/internship-card';
import { getServiceContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Company profile' };

export default async function CompanyProfile() {
  const { company, recruiters } = await getOwnCompany(await getServiceContext());
  return (
    <>
      <PageHeader title="Company profile" description="Managed by the platform owner. Contact them to change details or to add recruiters." />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Section title="Details">
          <div className="flex flex-col gap-6 p-5">
            <div className="flex items-center gap-4">
              <CompanyMark name={company.name} logoUrl={company.logoUrl} className="size-14 text-lg" />
              <div>
                <p className="text-lg font-semibold">{company.name}</p>
                <Badge tone={company.status === 'ACTIVE' ? 'success' : 'danger'}>{company.status === 'ACTIVE' ? 'Active' : 'Suspended'}</Badge>
              </div>
            </div>
            {company.description ? <p className="whitespace-pre-line text-sm leading-relaxed">{company.description}</p> : null}
            <DefinitionList
              items={[
                { label: 'Industry', value: company.industry },
                { label: 'Website', value: company.website ? <a className="text-primary hover:underline" href={company.website} target="_blank" rel="noopener noreferrer">{company.website}</a> : '—' },
                { label: 'Contact email', value: company.contactEmail },
                { label: 'Phone', value: company.contactPhone ?? '—' },
              ]}
            />
          </div>
        </Section>
        <Section title="Recruiters" description="People who can post and manage applicants for this company.">
          <ul className="divide-y">
            {recruiters.map((r) => (
              <li key={r.id} className="px-5 py-3">
                <p className="text-sm font-medium">{r.name}</p>
                <p className="text-xs text-muted-foreground">{r.email}</p>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}
