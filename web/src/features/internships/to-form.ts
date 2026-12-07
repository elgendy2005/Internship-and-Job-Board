import type { InternshipView } from '@ijb/api/domain';
import type { InternshipFormDefaults } from './form-defaults';

export function internshipToForm(i: InternshipView): InternshipFormDefaults {
  return {
    title: i.title,
    description: i.description,
    location: i.location,
    workArrangement: i.workArrangement,
    type: i.type,
    skillsText: i.skills.join(', '),
    qualificationsText: i.qualifications.join('\n'),
    requirements: i.requirements,
    durationWeeks: String(i.durationWeeks),
    positions: String(i.positions),
    deadlineDate: i.deadlineDate,
    careerOfficeId: i.careerOffice?.id ?? '',
    hasCompensation: !!i.compensation,
    compensationAmount: i.compensation ? String(i.compensation.amount) : '',
    compensationCurrency: i.compensation?.currency ?? 'EGP',
    compensationPeriod: i.compensation?.period ?? 'MONTH',
    links: i.links,
  };
}
