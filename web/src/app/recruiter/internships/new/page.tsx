import { listActiveCareerOffices } from '@ijb/api/domain';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/app/page';
import { EMPTY_INTERNSHIP } from '@/features/internships/form-defaults';
import { InternshipForm } from '@/features/internships/internship-form';
import { env } from '@/lib/env';
import { getServiceContext } from '@/lib/session';

export const metadata: Metadata = { title: 'New internship' };

export default async function NewInternship() {
  await getServiceContext();
  const offices = await listActiveCareerOffices();
  return (
    <>
      <PageHeader
        back={{ href: '/recruiter/internships', label: 'Internships' }}
        title="New internship"
        description="New postings start as Pending and become visible to students only after a Career Office approves them."
      />
      <div className="rounded-xl border bg-card p-5 sm:p-8">
        <InternshipForm mode="create" defaults={{ ...EMPTY_INTERNSHIP, careerOfficeId: offices.length === 1 ? offices[0]!.id : '' }} careerOffices={offices} timeZone={env.PLATFORM_TIMEZONE} />
      </div>
    </>
  );
}
