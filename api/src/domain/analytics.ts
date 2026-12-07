import { APPLICATION_STATUSES, INTERNSHIP_STATUSES, ROLES, todayInZone, type ApplicationStatus, type InternshipStatus, type Role } from '@ijb/shared';
import { Application, AuditLog, CareerOffice, Company, Internship, User } from '@ijb/api/database';
import { authorize, requireCareerOfficeId, requireCompanyId, type ServiceContext } from './context';
import { companyApplicationTrend } from './engagement';
import { oid } from './util';
import type { CareerOfficeStats, PlatformOverview, RecruiterStats } from '@ijb/shared';

function zeroed<K extends string>(keys: readonly K[]): Record<K, number> {
  return Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
}

/** Owner overview. Every figure is computed live from MongoDB. */
export async function getPlatformOverview(ctx: ServiceContext, days = 30): Promise<PlatformOverview> {
  authorize(ctx, 'analytics:view');
  const since = new Date(ctx.now.getTime() - days * 86_400_000);

  const [usersByRole, companies, activeCompanies, offices, internshipsByStatus, appsByStatus, registrations, applicationsTrend, recent] =
    await Promise.all([
      User.aggregate<{ _id: Role; n: number }>([{ $group: { _id: '$role', n: { $sum: 1 } } }]),
      Company.countDocuments(),
      Company.countDocuments({ status: 'ACTIVE' }),
      CareerOffice.countDocuments(),
      Internship.aggregate<{ _id: InternshipStatus; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      Application.aggregate<{ _id: ApplicationStatus; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      User.aggregate<{ _id: string; n: number }>([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: ctx.timeZone } }, n: { $sum: 1 } } },
      ]),
      Application.aggregate<{ _id: string; n: number }>([
        { $match: { appliedAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$appliedAt', timezone: ctx.timeZone } }, n: { $sum: 1 } } },
      ]),
      AuditLog.find({ action: { $ne: 'USER_SIGNED_IN' } }).sort({ at: -1 }).limit(8).lean(),
    ]);

  const roles = zeroed(ROLES);
  for (const r of usersByRole) roles[r._id] = r.n;
  const internships = zeroed(INTERNSHIP_STATUSES);
  for (const r of internshipsByStatus) internships[r._id] = r.n;
  const applications = zeroed(APPLICATION_STATUSES);
  for (const r of appsByStatus) applications[r._id] = r.n;

  const regMap = new Map(registrations.map((r) => [r._id, r.n]));
  const appMap = new Map(applicationsTrend.map((r) => [r._id, r.n]));
  const trend: { date: string; registrations: number; applications: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = todayInZone(new Date(ctx.now.getTime() - i * 86_400_000), ctx.timeZone);
    trend.push({ date, registrations: regMap.get(date) ?? 0, applications: appMap.get(date) ?? 0 });
  }

  return {
    totals: {
      users: Object.values(roles).reduce((a, b) => a + b, 0),
      students: roles.STUDENT,
      recruiters: roles.RECRUITER,
      careerOfficeAdmins: roles.CAREER_OFFICE,
      owners: roles.OWNER,
      companies,
      activeCompanies,
      careerOffices: offices,
      internships: Object.values(internships).reduce((a, b) => a + b, 0),
      applications: Object.values(applications).reduce((a, b) => a + b, 0),
    },
    internshipsByStatus: internships,
    applicationsByStatus: applications,
    trend,
    recentActivity: recent.map((a) => ({ id: a._id.toString(), action: a.action, summary: a.summary, actorEmail: a.actorEmail ?? 'system', at: a.at.toISOString() })),
  };
}

/** Small dashboards for the other roles. Each one is scoped to the caller. */
export async function getRecruiterStats(ctx: ServiceContext): Promise<RecruiterStats> {
  const actor = authorize(ctx, 'application:view-company');
  const companyId = oid(requireCompanyId(actor));
  const [internships, apps] = await Promise.all([
    Internship.aggregate<{ _id: InternshipStatus; n: number }>([{ $match: { companyId } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Application.aggregate<{ _id: ApplicationStatus; n: number }>([{ $match: { companyId } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  const i = zeroed(INTERNSHIP_STATUSES);
  for (const r of internships) i[r._id] = r.n;
  const a = zeroed(APPLICATION_STATUSES);
  for (const r of apps) a[r._id] = r.n;
  return { internshipsByStatus: i, applicationsByStatus: a, trend: await companyApplicationTrend(ctx) };
}

export async function getCareerOfficeStats(ctx: ServiceContext): Promise<CareerOfficeStats> {
  const actor = authorize(ctx, 'internship:review');
  const match = actor.role === 'OWNER' ? {} : { careerOfficeId: oid(requireCareerOfficeId(actor)) };
  const rows = await Internship.aggregate<{ _id: InternshipStatus; n: number }>([{ $match: match }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const s = zeroed(INTERNSHIP_STATUSES);
  for (const r of rows) s[r._id] = r.n;
  return s;
}
