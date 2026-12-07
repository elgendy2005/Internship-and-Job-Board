import type { CareerOfficeOption, InternshipView } from '@ijb/shared';
import { PageHeader } from '@/components/app/page';
import { InternshipForm } from '@/features/internships/internship-form';
import { internshipToForm } from '@/features/internships/to-form';
import { env } from '@/lib/env';
import { load } from '@/lib/api/server';

export default async function EditInternship({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [internship, offices] = await Promise.all([
    load<InternshipView>(`/recruiter/internships/${encodeURIComponent(id)}`),
    load<CareerOfficeOption[]>('/career-offices/active'),
  ]);
  return (
    <>
      <PageHeader back={{ href: `/recruiter/internships/${id}`, label: internship.title }} title="Edit internship" />
      <div className="rounded-2xl border bg-card p-5 shadow-soft sm:p-8">
        <InternshipForm mode="edit" internshipId={id} defaults={internshipToForm(internship)} careerOffices={offices} timeZone={env.PLATFORM_TIMEZONE} />
      </div>
    </>
  );
}
