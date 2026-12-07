import type { CompensationPeriod, InternshipType, WorkArrangement } from '@ijb/shared';

/** Plain data shared by server pages and the client form (must not live in a 'use client' module). */
export interface InternshipFormDefaults {
  title: string;
  description: string;
  location: string;
  workArrangement: WorkArrangement | '';
  type: InternshipType | '';
  skillsText: string;
  qualificationsText: string;
  requirements: string;
  durationWeeks: string;
  positions: string;
  deadlineDate: string;
  careerOfficeId: string;
  hasCompensation: boolean;
  compensationAmount: string;
  compensationCurrency: string;
  compensationPeriod: CompensationPeriod;
  links: { label: string; url: string }[];
}

export const EMPTY_INTERNSHIP: InternshipFormDefaults = {
  title: '',
  description: '',
  location: '',
  workArrangement: '',
  type: '',
  skillsText: '',
  qualificationsText: '',
  requirements: '',
  durationWeeks: '8',
  positions: '1',
  deadlineDate: '',
  careerOfficeId: '',
  hasCompensation: false,
  compensationAmount: '',
  compensationCurrency: 'EGP',
  compensationPeriod: 'MONTH',
  links: [],
};

