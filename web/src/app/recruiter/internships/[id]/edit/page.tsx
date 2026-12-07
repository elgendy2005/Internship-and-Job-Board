import { isDomainError } from '@ijb/shared';
import { getCompanyInternship, listActiveCareerOffices } from '@ijb/api/domain';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/app/page';
import { InternshipForm } from '@/features/internships/internship-form';
import { internshipToForm } from '@/features/internships/to-form';
import { env } from '@/lib/env';
import { getServiceContext } from '@/lib/session';

export default async function EditInternship({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [internship, offices] = await Promise.all([
    getCompanyInternship(await getServiceContext(), id).catch((e) => {
      if (isDomainError(e) && e.code === 'NOT_FOUND') notFound();
      throw e;
    }),
    listActiveCareerOffices(),
  ]);
  return (
    <>
      <PageHeader back={{ href: `/recruiter/internships/${id}`, label: internship.title }} title="Edit internship" />
      <div className="rounded-xl border bg-card p-5 sm:p-8">
        <InternshipForm mode="edit" internshipId={id} defaults={internshipToForm(internship)} careerOffices={offices} timeZone={env.PLATFORM_TIMEZONE} />
      </div>
    </>
  );
}
