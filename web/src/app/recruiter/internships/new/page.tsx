import type { CareerOfficeOption } from '@ijb/shared';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/app/page';
import { EMPTY_INTERNSHIP } from '@/features/internships/form-defaults';
import { InternshipForm } from '@/features/internships/internship-form';
import { env } from '@/lib/env';
import { load } from '@/lib/api/server';

export const metadata: Metadata = { title: 'New internship' };

export default async function NewInternship() {
  const offices = await load<CareerOfficeOption[]>('/career-offices/active');
  return (
    <>
      <PageHeader
        back={{ href: '/recruiter/internships', label: 'Internships' }}
        title="New internship"
        description="New postings start as Pending and become visible to students only after a Career Office approves them."
      />
      <div className="rounded-2xl border bg-card p-5 shadow-soft sm:p-8">
        <InternshipForm mode="create" defaults={{ ...EMPTY_INTERNSHIP, careerOfficeId: offices.length === 1 ? offices[0]!.id : '' }} careerOffices={offices} timeZone={env.PLATFORM_TIMEZONE} />
      </div>
    </>
  );
}
