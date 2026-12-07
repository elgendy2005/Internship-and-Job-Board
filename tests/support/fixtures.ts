import type { InternshipType, Role } from '@ijb/shared';
import { CareerOffice, Company, Internship, User } from '@ijb/api/database';
import { endOfDayInZone } from '@ijb/shared';
import { makeContext, type Actor, type ServiceContext } from '@ijb/api/domain';

export const TZ = 'Africa/Cairo';
/** A fixed "now" for deterministic deadline tests: 7 Dec 2026, 12:00 Cairo. */
export const NOW = new Date('2026-12-07T10:00:00Z');

let seq = 0;
const next = () => ++seq;

export async function createUser(
  role: Role,
  extra: { companyId?: string; careerOfficeId?: string; email?: string; status?: 'ACTIVE' | 'SUSPENDED' } = {},
) {
  const n = next();
  const user = await User.create({
    email: extra.email ?? `${role.toLowerCase()}${n}@example.test`,
    emailVerified: true,
    name: `${role[0]}${role.slice(1).toLowerCase()} User ${n}`,
    role,
    roleSource: role === 'STUDENT' ? 'DEFAULT' : 'ADMIN_GRANT',
    companyId: extra.companyId ?? null,
    careerOfficeId: extra.careerOfficeId ?? null,
    status: extra.status ?? 'ACTIVE',
  });
  return user;
}

export function actorOf(user: Awaited<ReturnType<typeof createUser>>): Actor {
  return {
    id: user._id.toHexString(),
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    companyId: user.companyId?.toString() ?? null,
    careerOfficeId: user.careerOfficeId?.toString() ?? null,
  };
}

export function ctxFor(user: Awaited<ReturnType<typeof createUser>> | null, now: Date = NOW): ServiceContext {
  return makeContext(user ? actorOf(user) : null, { now, timeZone: TZ });
}

export async function createCompany(name = `Company ${next()}`, status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE') {
  const owner = await User.findOne({ role: 'OWNER' }) ?? (await createUser('OWNER'));
  return Company.create({
    name,
    slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${next()}`,
    industry: 'Software',
    contactEmail: 'contact@company.test',
    createdBy: owner._id,
    status,
  });
}

export async function createOffice(name = `Career Office ${next()}`) {
  const owner = await User.findOne({ role: 'OWNER' }) ?? (await createUser('OWNER'));
  return CareerOffice.create({ name, university: 'Example University', contactEmail: 'office@uni.test', createdBy: owner._id });
}

/** A complete, valid posting form payload. */
export function postingInput(careerOfficeId: string, overrides: Record<string, unknown> = {}) {
  return {
    title: 'Backend Engineering Intern',
    description: 'Build and test REST APIs with Node.js and MongoDB alongside our platform team.',
    location: 'Cairo, Egypt',
    workArrangement: 'HYBRID',
    type: 'SUMMER',
    skills: ['Node.js', 'MongoDB'],
    qualifications: ['Computer science student'],
    requirements: 'Available for 10 weeks.',
    durationWeeks: 10,
    positions: 3,
    deadlineDate: '2027-01-31',
    careerOfficeId,
    links: [],
    ...overrides,
  };
}

/** Insert an internship directly (bypassing validation), e.g. with a past deadline. */
export async function insertInternship(opts: {
  companyId: string;
  careerOfficeId: string;
  createdBy: string;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  deadlineDate?: string;
  title?: string;
  skills?: string[];
  location?: string;
  type?: InternshipType;
}) {
  const deadlineDate = opts.deadlineDate ?? '2027-01-31';
  return Internship.create({
    companyId: opts.companyId,
    careerOfficeId: opts.careerOfficeId,
    createdBy: opts.createdBy,
    title: opts.title ?? 'Data Analyst Intern',
    description: 'Analyse product usage data and build dashboards for the growth team.',
    location: opts.location ?? 'Remote',
    workArrangement: 'REMOTE',
    type: opts.type ?? 'SUMMER',
    skills: opts.skills ?? ['SQL', 'Python'],
    qualifications: ['Statistics background'],
    durationWeeks: 8,
    positions: 2,
    deadlineDate,
    deadlineAt: endOfDayInZone(deadlineDate, TZ),
    status: opts.status ?? 'APPROVED',
  });
}

/** A whole scenario: owner, office + admin, company + recruiter, student. */
export async function world() {
  const owner = await createUser('OWNER');
  const office = await createOffice();
  const officer = await createUser('CAREER_OFFICE', { careerOfficeId: office._id.toString() });
  const company = await createCompany();
  const recruiter = await createUser('RECRUITER', { companyId: company._id.toString() });
  const student = await createUser('STUDENT');
  return { owner, office, officer, company, recruiter, student };
}
