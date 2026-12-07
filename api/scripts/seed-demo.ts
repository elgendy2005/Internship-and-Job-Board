/**
 * Demo data for local development, screenshots and the live demo. FICTIONAL TEST DATA ONLY:
 * invented names, @ijb.test emails (a reserved TLD) and example.com CV links.
 *
 *   npm run seed:demo             add demo data if it is not there yet
 *   npm run seed:demo -- --reset  wipe ALL collections first (refuses unless the DB looks like a dev DB)
 *
 * Seeded users sign in through the development-only test sign-in with their @ijb.test email.
 */
import { endOfDayInZone, todayInZone, type ApplicationStatus } from '@ijb/shared';
import {
  Account,
  Application,
  AuditLog,
  CareerOffice,
  Company,
  connectDb,
  disconnectDb,
  Internship,
  syncIndexes,
  User,
} from '@ijb/api/database';
import mongoose from 'mongoose';

const TZ = process.env.PLATFORM_TIMEZONE || 'Africa/Cairo';
const reset = process.argv.includes('--reset');
const now = new Date();
const today = todayInZone(now, TZ);
const plusDays = (n: number) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

await connectDb();
if (reset) {
  const users = await User.countDocuments({ email: { $not: /@ijb\.test$/ } });
  if (users > 0 && !process.argv.includes('--force')) {
    console.error(`✖ Refusing to reset: ${users} non-test user(s) exist. Pass --force if you really mean it.`);
    process.exit(1);
  }
  await mongoose.connection.db!.dropDatabase();
  console.log('• Database reset');
}
await syncIndexes();

if (await Company.exists({ slug: 'nile-analytics' })) {
  console.log('✔ Demo data already present. Use --reset to recreate it.');
  await disconnectDb();
  process.exit(0);
}

async function user(email: string, name: string, role: 'OWNER' | 'CAREER_OFFICE' | 'RECRUITER' | 'STUDENT', extra: Record<string, unknown> = {}) {
  const u = await User.create({
    email,
    emailVerified: true,
    name,
    role,
    roleSource: role === 'OWNER' ? 'BOOTSTRAP' : role === 'STUDENT' ? 'DEFAULT' : 'EMAIL_AUTHORIZATION',
    lastLoginAt: daysAgo(Math.floor(Math.random() * 5)),
    createdAt: daysAgo(10 + Math.floor(Math.random() * 18)),
    ...extra,
  });
  await Account.create({ userId: u._id, provider: 'test-login', providerAccountId: `test:${email}`, emailAtLink: email });
  return u;
}

const owner = await user('owner@ijb.test', 'Platform Owner', 'OWNER');
const by = { addedBy: owner._id, addedAt: daysAgo(25) };

const ecu = await CareerOffice.create({
  name: 'ECU Career Center',
  university: 'Egyptian Chinese University',
  description: 'Reviews internship postings for all ECU faculties.',
  contactEmail: 'careers@ijb.test',
  adminEmails: [{ email: 'career@ijb.test', ...by }],
  createdBy: owner._id,
});
const eng = await CareerOffice.create({
  name: 'Engineering Placement Office',
  university: 'Egyptian Chinese University: Faculty of Engineering',
  description: 'Engineering-specific placements and co-op programmes.',
  contactEmail: 'placement-office@ijb.test',
  adminEmails: [{ email: 'placement@ijb.test', ...by }],
  createdBy: owner._id,
});

const companies = await Company.insertMany([
  {
    name: 'Nile Analytics',
    slug: 'nile-analytics',
    industry: 'Data & AI',
    description: 'A fictional analytics studio that builds dashboards and forecasting tools for retailers.',
    website: 'https://example.com/nile-analytics',
    contactEmail: 'hello@ijb.test',
    authorizedEmails: [
      { email: 'recruiter@ijb.test', ...by },
      { email: 'hr@ijb.test', ...by },
    ],
    createdBy: owner._id,
  },
  {
    name: 'Pyramid Software',
    slug: 'pyramid-software',
    industry: 'Software',
    description: 'A fictional product company building developer tools.',
    website: 'https://example.com/pyramid',
    contactEmail: 'jobs@ijb.test',
    authorizedEmails: [{ email: 'talent@ijb.test', ...by }],
    createdBy: owner._id,
  },
  {
    name: 'Delta Health Tech',
    slug: 'delta-health-tech',
    industry: 'Healthcare',
    description: 'A fictional clinic-management platform.',
    contactEmail: 'people@ijb.test',
    authorizedEmails: [{ email: 'careers.delta@ijb.test', ...by }],
    createdBy: owner._id,
  },
]);
const [nile, pyramid, delta] = companies as [(typeof companies)[number], (typeof companies)[number], (typeof companies)[number]];

const officer = await user('career@ijb.test', 'Hana Career Office', 'CAREER_OFFICE', { careerOfficeId: ecu._id });
await user('placement@ijb.test', 'Karim Placement Office', 'CAREER_OFFICE', { careerOfficeId: eng._id });
const recruiter = await user('recruiter@ijb.test', 'Youssef Recruiter', 'RECRUITER', { companyId: nile._id });
const recruiter2 = await user('talent@ijb.test', 'Dina Talent', 'RECRUITER', { companyId: pyramid._id });
const recruiter3 = await user('careers.delta@ijb.test', 'Tamer Delta', 'RECRUITER', { companyId: delta._id });

const students = await Promise.all(
  [
    ['student@ijb.test', 'Mariam Student', 'Egyptian Chinese University'],
    ['omar@ijb.test', 'Omar Student', 'Egyptian Chinese University'],
    ['laila@ijb.test', 'Laila Student', null],
    ['nour@ijb.test', 'Nour Student', 'Egyptian Chinese University'],
    ['ziad@ijb.test', 'Ziad Student', null],
    ['salma@ijb.test', 'Salma Student', 'Egyptian Chinese University'],
  ].map(([email, name, university]) => user(email!, name!, 'STUDENT', { university })),
);

type Spec = {
  company: typeof nile;
  createdBy: typeof recruiter;
  office: typeof ecu;
  title: string;
  description: string;
  location: string;
  workArrangement: 'REMOTE' | 'ON_SITE' | 'HYBRID';
  type: 'SUMMER' | 'PART_TIME' | 'FULL_TIME' | 'CO_OP' | 'RESEARCH';
  skills: string[];
  qualifications: string[];
  durationWeeks: number;
  positions: number;
  deadline: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdDaysAgo: number;
  compensation?: { amount: number; currency: string; period: 'MONTH' };
  rejectionReason?: string;
};

const specs: Spec[] = [
  {
    company: nile, createdBy: recruiter, office: ecu, title: 'Data Analyst Intern',
    description: 'Join the analytics team to clean retail sales data, build dashboards and present weekly insights to product managers. You will pair with a senior analyst and own one dashboard end to end.',
    location: 'Cairo, Egypt', workArrangement: 'HYBRID', type: 'SUMMER', skills: ['SQL', 'Python', 'Power BI'],
    qualifications: ['Third- or fourth-year student in CS, Statistics or Business Informatics', 'Comfortable with spreadsheets and basic statistics'],
    durationWeeks: 10, positions: 3, deadline: plusDays(21), status: 'APPROVED', createdDaysAgo: 12, compensation: { amount: 6000, currency: 'EGP', period: 'MONTH' },
  },
  {
    company: nile, createdBy: recruiter, office: ecu, title: 'Machine Learning Research Intern',
    description: 'Prototype demand-forecasting models and evaluate them against our current baseline. Includes reading papers, running experiments and writing a short technical report.',
    location: 'Remote', workArrangement: 'REMOTE', type: 'RESEARCH', skills: ['Python', 'scikit-learn', 'Pandas'],
    qualifications: ['Completed a machine learning course', 'Able to read and summarise research papers'],
    durationWeeks: 12, positions: 1, deadline: plusDays(35), status: 'APPROVED', createdDaysAgo: 9,
  },
  {
    company: nile, createdBy: recruiter, office: ecu, title: 'Frontend Engineering Intern',
    description: 'Build accessible React components for our customer dashboard, write tests and take part in code review with the web team.',
    location: 'Cairo, Egypt', workArrangement: 'ON_SITE', type: 'PART_TIME', skills: ['React', 'TypeScript', 'CSS'],
    qualifications: ['Built at least one web project with React'],
    durationWeeks: 16, positions: 2, deadline: plusDays(6), status: 'PENDING', createdDaysAgo: 2,
  },
  {
    company: nile, createdBy: recruiter, office: ecu, title: 'Business Intelligence Intern',
    description: 'Support the BI team with reporting. Apply quickly.',
    location: 'Cairo, Egypt', workArrangement: 'ON_SITE', type: 'SUMMER', skills: ['Excel'],
    qualifications: ['Any major'], durationWeeks: 8, positions: 2, deadline: plusDays(14), status: 'REJECTED', createdDaysAgo: 6,
    rejectionReason: 'Please describe the actual tasks and the expected weekly hours. The description is too short for students to evaluate.',
  },
  {
    company: pyramid, createdBy: recruiter2, office: eng, title: 'Backend Engineering Intern (Node.js)',
    description: 'Design and test REST APIs for our developer platform using Node.js, TypeScript and MongoDB. You will ship a real feature behind a flag by the end of the internship.',
    location: 'New Administrative Capital, Egypt', workArrangement: 'HYBRID', type: 'SUMMER', skills: ['Node.js', 'TypeScript', 'MongoDB', 'REST'],
    qualifications: ['Data structures and algorithms course', 'Familiar with Git'],
    durationWeeks: 10, positions: 4, deadline: plusDays(28), status: 'APPROVED', createdDaysAgo: 15, compensation: { amount: 8000, currency: 'EGP', period: 'MONTH' },
  },
  {
    company: pyramid, createdBy: recruiter2, office: eng, title: 'DevOps Co-op',
    description: 'Automate CI/CD pipelines with GitHub Actions and Docker, improve observability, and document runbooks with the platform team over a six-month co-op.',
    location: 'Remote', workArrangement: 'REMOTE', type: 'CO_OP', skills: ['Docker', 'GitHub Actions', 'Linux'],
    qualifications: ['Comfortable on the Linux command line'], durationWeeks: 24, positions: 1, deadline: plusDays(45), status: 'APPROVED', createdDaysAgo: 7,
  },
  {
    company: pyramid, createdBy: recruiter2, office: eng, title: 'QA Automation Intern',
    description: 'Write Playwright end-to-end tests and Gherkin scenarios for our web console, and help the team adopt BDD.',
    location: 'Cairo, Egypt', workArrangement: 'HYBRID', type: 'PART_TIME', skills: ['Playwright', 'JavaScript', 'Testing'],
    qualifications: ['Interest in software quality'], durationWeeks: 12, positions: 2, deadline: plusDays(-3), status: 'APPROVED', createdDaysAgo: 26,
  },
  {
    company: delta, createdBy: recruiter3, office: ecu, title: 'Product Design Intern',
    description: 'Run usability sessions with clinic staff, turn findings into Figma prototypes and work with engineers on the appointment-booking flow.',
    location: 'Alexandria, Egypt', workArrangement: 'ON_SITE', type: 'SUMMER', skills: ['Figma', 'User research', 'Prototyping'],
    qualifications: ['A portfolio with at least two projects'], durationWeeks: 8, positions: 1, deadline: plusDays(18), status: 'APPROVED', createdDaysAgo: 5,
  },
  {
    company: delta, createdBy: recruiter3, office: ecu, title: 'Mobile Developer Intern (Flutter)',
    description: 'Help build the patient companion app in Flutter: screens, state management, and integration with our booking API.',
    location: 'Remote', workArrangement: 'REMOTE', type: 'FULL_TIME', skills: ['Flutter', 'Dart', 'REST'],
    qualifications: ['Published or demo-able mobile app'], durationWeeks: 12, positions: 2, deadline: plusDays(9), status: 'PENDING', createdDaysAgo: 1,
  },
];

const internships = [];
for (const s of specs) {
  const createdAt = daysAgo(s.createdDaysAgo);
  const reviewedAt = s.status === 'PENDING' ? null : new Date(createdAt.getTime() + 86_400_000);
  const reviewer = s.office._id.equals(ecu._id) ? officer : owner;
  internships.push(
    await Internship.create({
      companyId: s.company._id,
      createdBy: s.createdBy._id,
      careerOfficeId: s.office._id,
      title: s.title,
      description: s.description,
      location: s.location,
      workArrangement: s.workArrangement,
      type: s.type,
      skills: s.skills,
      qualifications: s.qualifications,
      requirements: 'Available for the full duration of the internship.',
      durationWeeks: s.durationWeeks,
      positions: s.positions,
      deadlineDate: s.deadline,
      deadlineAt: endOfDayInZone(s.deadline, TZ),
      compensation: s.compensation ?? null,
      status: s.status,
      rejectionReason: s.rejectionReason ?? null,
      reviewedBy: reviewedAt ? reviewer._id : null,
      reviewedAt,
      reviewHistory: [
        { decision: 'SUBMITTED', actorId: s.createdBy._id, actorRole: 'RECRUITER', at: createdAt },
        ...(reviewedAt ? [{ decision: s.status, reason: s.rejectionReason ?? null, actorId: reviewer._id, actorRole: reviewer.role, at: reviewedAt }] : []),
      ],
      createdAt,
    }),
  );
}

// Applications along the whole workflow, with consistent histories.
const path = ['APPLIED', 'SHORTLISTED', 'INTERVIEW', 'OFFER'] as const;
const plan: [number, number, ApplicationStatus][] = [
  // [internship index, student index, final status]
  [0, 0, 'INTERVIEW'], [0, 1, 'SHORTLISTED'], [0, 2, 'APPLIED'], [0, 3, 'REJECTED'], [0, 4, 'OFFER'],
  [1, 0, 'APPLIED'], [1, 5, 'SHORTLISTED'],
  [4, 0, 'OFFER'], [4, 1, 'APPLIED'], [4, 2, 'INTERVIEW'], [4, 5, 'REJECTED'],
  [5, 3, 'APPLIED'], [6, 1, 'SHORTLISTED'], [6, 4, 'REJECTED'], [7, 5, 'APPLIED'], [7, 2, 'SHORTLISTED'],
];
const recruiterFor = (companyId: mongoose.Types.ObjectId) => [recruiter, recruiter2, recruiter3].find((r) => r.companyId?.equals(companyId))!;
for (const [ii, si, final] of plan) {
  const internship = internships[ii]!;
  const student = students[si]!;
  const appliedAt = new Date(internship.createdAt.getTime() + (2 + si) * 3_600_000 * 7);
  const history: Record<string, unknown>[] = [{ from: null, to: 'APPLIED', changedBy: student._id, changedByRole: 'STUDENT', at: appliedAt }];
  const target = final === 'REJECTED' ? 1 : path.indexOf(final as (typeof path)[number]);
  let t = appliedAt.getTime();
  const rec = recruiterFor(internship.companyId);
  for (let i = 1; i <= target; i++) {
    t += 86_400_000;
    history.push({
      from: path[i - 1], to: path[i], changedBy: rec._id, changedByRole: 'RECRUITER', at: new Date(t),
      note: path[i] === 'INTERVIEW' ? 'Interview scheduled. Check your email for the meeting link.' : path[i] === 'OFFER' ? 'Congratulations! The offer letter is on its way.' : null,
    });
  }
  if (final === 'REJECTED') {
    t += 86_400_000;
    history.push({ from: history.at(-1)!.to, to: 'REJECTED', changedBy: rec._id, changedByRole: 'RECRUITER', at: new Date(t), note: 'Thank you for applying. We moved forward with other candidates.' });
  }
  await Application.create({
    studentId: student._id,
    internshipId: internship._id,
    companyId: internship.companyId,
    cvUrl: `https://example.com/cv/${student.email.split('@')[0]}.pdf`,
    status: final,
    statusHistory: history,
    appliedAt,
  });
  await Internship.updateOne({ _id: internship._id }, { $inc: { applicationCount: 1 } });
}

await AuditLog.create({
  actorId: owner._id, actorEmail: owner.email, actorRole: 'OWNER', action: 'SETTINGS_UPDATED', targetType: 'Seed',
  summary: 'Demo data seeded (fictional test data)', at: now,
});

console.log(`✔ Seeded: 2 career offices, 3 companies, ${specs.length} internships, ${plan.length} applications, ${students.length + 6} users.`);
console.log('  Sign in (dev, ENABLE_TEST_AUTH=true) as owner@ijb.test, career@ijb.test, recruiter@ijb.test, talent@ijb.test or student@ijb.test.');
await disconnectDb();
