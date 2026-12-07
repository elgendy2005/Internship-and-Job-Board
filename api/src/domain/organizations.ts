import {
  authorizedEmailSchema,
  careerOfficeSchema,
  companySchema,
  conflict,
  escapeRegExp,
  forbidden,
  notFound,
  objectIdSchema,
  orgStatusSchema,
  slugify,
  type OrgStatus,
} from '@ijb/shared';
import { Application, CareerOffice, Company, Internship, isDuplicateKeyError, User } from '@ijb/api/database';
import { recordAudit } from './audit';
import { authorize, requireCompanyId, type ServiceContext } from './context';
import { iso, oid, pageArgs, parseInput, toPage, type Page } from './util';

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface AuthorizedEmailView {
  email: string;
  addedAt: string | null;
  /** The user currently signed up with this email, if any. */
  user: { id: string; name: string; role: string } | null;
}

export interface CompanyView {
  id: string;
  name: string;
  slug: string;
  description: string;
  website: string | null;
  logoUrl: string | null;
  industry: string;
  contactEmail: string;
  contactPhone: string | null;
  status: OrgStatus;
  createdAt: string | null;
  authorizedEmailCount: number;
}

export interface CareerOfficeView {
  id: string;
  name: string;
  university: string;
  description: string;
  contactEmail: string;
  status: OrgStatus;
  createdAt: string | null;
  adminEmailCount: number;
}

type CompanyLean = {
  _id: { toString(): string };
  name: string;
  slug: string;
  description?: string | null;
  website?: string | null;
  logoUrl?: string | null;
  industry: string;
  contactEmail: string;
  contactPhone?: string | null;
  status: string;
  createdAt?: Date;
  authorizedEmails?: { email: string }[];
};

export function companyView(c: CompanyLean): CompanyView {
  return {
    id: c._id.toString(),
    name: c.name,
    slug: c.slug,
    description: c.description ?? '',
    website: c.website ?? null,
    logoUrl: c.logoUrl ?? null,
    industry: c.industry,
    contactEmail: c.contactEmail,
    contactPhone: c.contactPhone ?? null,
    status: c.status as OrgStatus,
    createdAt: iso(c.createdAt),
    authorizedEmailCount: c.authorizedEmails?.length ?? 0,
  };
}

type OfficeLean = {
  _id: { toString(): string };
  name: string;
  university: string;
  description?: string | null;
  contactEmail: string;
  status: string;
  createdAt?: Date;
  adminEmails?: { email: string }[];
};

export function careerOfficeView(o: OfficeLean): CareerOfficeView {
  return {
    id: o._id.toString(),
    name: o.name,
    university: o.university,
    description: o.description ?? '',
    contactEmail: o.contactEmail,
    status: o.status as OrgStatus,
    createdAt: iso(o.createdAt),
    adminEmailCount: o.adminEmails?.length ?? 0,
  };
}

async function emailsWithUsers(entries: { email: string; addedAt?: Date | null }[]): Promise<AuthorizedEmailView[]> {
  const users = await User.find({ email: { $in: entries.map((e) => e.email) } }, { email: 1, name: 1, role: 1 }).lean();
  const byEmail = new Map(users.map((u) => [u.email, u]));
  return entries.map((e) => {
    const u = byEmail.get(e.email);
    return { email: e.email, addedAt: iso(e.addedAt), user: u ? { id: u._id.toString(), name: u.name, role: u.role } : null };
  });
}

/** An email may authorize exactly one organization (company OR career office). */
async function assertEmailUnclaimed(email: string): Promise<void> {
  const [c, o] = await Promise.all([
    Company.findOne({ 'authorizedEmails.email': email }, { name: 1 }).lean(),
    CareerOffice.findOne({ 'adminEmails.email': email }, { name: 1 }).lean(),
  ]);
  if (c) throw conflict(`${email} is already authorized for the company "${c.name}".`);
  if (o) throw conflict(`${email} is already an administrator of the career office "${o.name}".`);
}

/** Give an already-registered user their new role at once, and bump sessionVersion. */
async function grantEmailRole(
  email: string,
  role: 'RECRUITER' | 'CAREER_OFFICE',
  orgId: string,
): Promise<void> {
  await User.updateOne(
    { email, emailVerified: true, role: 'STUDENT', roleSource: { $in: ['DEFAULT', 'EMAIL_AUTHORIZATION'] } },
    {
      $set: {
        role,
        roleSource: 'EMAIL_AUTHORIZATION',
        companyId: role === 'RECRUITER' ? oid(orgId) : null,
        careerOfficeId: role === 'CAREER_OFFICE' ? oid(orgId) : null,
      },
      $inc: { sessionVersion: 1 },
    },
  );
}

/** Revoke an email-derived role immediately (existing sessions are invalidated). */
async function revokeEmailRole(filter: Record<string, unknown>): Promise<number> {
  const r = await User.updateMany(
    { ...filter, roleSource: 'EMAIL_AUTHORIZATION' },
    { $set: { role: 'STUDENT', roleSource: 'DEFAULT', companyId: null, careerOfficeId: null }, $inc: { sessionVersion: 1 } },
  );
  return r.modifiedCount;
}

// ---------------------------------------------------------------------------
// Companies (Owner)
// ---------------------------------------------------------------------------

export async function listCompanies(
  ctx: ServiceContext,
  opts: { q?: string; status?: OrgStatus; page?: number } = {},
): Promise<Page<CompanyView & { recruiterCount: number; internshipCount: number }>> {
  authorize(ctx, 'company:manage');
  const filter: Record<string, unknown> = {};
  if (opts.q) filter.name = { $regex: escapeRegExp(opts.q.slice(0, 80)), $options: 'i' };
  if (opts.status) filter.status = opts.status;
  const { page, pageSize, skip } = pageArgs(opts.page, 20);
  const [docs, total] = await Promise.all([
    Company.find(filter).sort({ name: 1 }).skip(skip).limit(pageSize).lean(),
    Company.countDocuments(filter),
  ]);
  const ids = docs.map((d) => d._id);
  const [recruiters, internships] = await Promise.all([
    User.aggregate<{ _id: unknown; n: number }>([{ $match: { companyId: { $in: ids }, role: 'RECRUITER' } }, { $group: { _id: '$companyId', n: { $sum: 1 } } }]),
    Internship.aggregate<{ _id: unknown; n: number }>([{ $match: { companyId: { $in: ids } } }, { $group: { _id: '$companyId', n: { $sum: 1 } } }]),
  ]);
  const rc = new Map(recruiters.map((r) => [String(r._id), r.n]));
  const ic = new Map(internships.map((r) => [String(r._id), r.n]));
  return toPage(
    docs.map((d) => ({ ...companyView(d), recruiterCount: rc.get(d._id.toString()) ?? 0, internshipCount: ic.get(d._id.toString()) ?? 0 })),
    total,
    page,
    pageSize,
  );
}

export async function listCompanyOptions(ctx: ServiceContext): Promise<{ id: string; name: string }[]> {
  authorize(ctx, 'company:manage');
  const docs = await Company.find({}, { name: 1 }).sort({ name: 1 }).limit(500).lean();
  return docs.map((d) => ({ id: d._id.toString(), name: d.name }));
}

/** Public list of active companies (for the discovery filter). */
export async function listActiveCompanyNames(): Promise<{ id: string; name: string }[]> {
  const docs = await Company.find({ status: 'ACTIVE' }, { name: 1 }).sort({ name: 1 }).limit(500).lean();
  return docs.map((d) => ({ id: d._id.toString(), name: d.name }));
}

export async function getCompanyDetail(ctx: ServiceContext, companyId: string) {
  authorize(ctx, 'company:manage');
  const id = parseInput(objectIdSchema, companyId);
  const c = await Company.findById(id).lean();
  if (!c) throw notFound('Company not found.');
  const [emails, recruiters, internships, applicationCount] = await Promise.all([
    emailsWithUsers(c.authorizedEmails ?? []),
    User.find({ companyId: c._id, role: 'RECRUITER' }, { name: 1, email: 1, lastLoginAt: 1, status: 1 }).lean(),
    Internship.find({ companyId: c._id }, { title: 1, status: 1, deadlineDate: 1, applicationCount: 1, createdAt: 1 })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Application.countDocuments({ companyId: c._id }),
  ]);
  return {
    company: companyView(c),
    authorizedEmails: emails,
    recruiters: recruiters.map((r) => ({ id: r._id.toString(), name: r.name, email: r.email, status: r.status, lastLoginAt: iso(r.lastLoginAt) })),
    internships: internships.map((i) => ({
      id: i._id.toString(),
      title: i.title,
      status: i.status,
      deadlineDate: i.deadlineDate,
      applicationCount: i.applicationCount,
      createdAt: iso(i.createdAt),
    })),
    applicationCount,
  };
}

export async function createCompany(ctx: ServiceContext, input: unknown): Promise<CompanyView> {
  const actor = authorize(ctx, 'company:manage');
  const data = parseInput(companySchema, input);
  const base = slugify(data.name) || 'company';
  let slug = base;
  for (let i = 2; await Company.exists({ slug }); i++) slug = `${base}-${i}`;
  try {
    const doc = await Company.create({ ...data, slug, createdBy: actor.id });
    await recordAudit(actor, {
      action: 'COMPANY_CREATED',
      targetType: 'Company',
      targetId: doc._id.toString(),
      summary: `Company "${doc.name}" registered`,
    });
    return companyView(doc.toObject());
  } catch (err) {
    if (isDuplicateKeyError(err)) throw conflict('A company with this name already exists.');
    throw err;
  }
}

export async function updateCompany(ctx: ServiceContext, companyId: string, input: unknown): Promise<CompanyView> {
  const actor = authorize(ctx, 'company:manage');
  const id = parseInput(objectIdSchema, companyId);
  const data = parseInput(companySchema, input);
  const doc = await Company.findByIdAndUpdate(
    id,
    { $set: { ...data, website: data.website ?? null, logoUrl: data.logoUrl ?? null, contactPhone: data.contactPhone ?? null } },
    { returnDocument: 'after', runValidators: true },
  ).lean();
  if (!doc) throw notFound('Company not found.');
  await recordAudit(actor, { action: 'COMPANY_UPDATED', targetType: 'Company', targetId: id, summary: `Company "${doc.name}" updated` });
  return companyView(doc);
}

export async function setCompanyStatus(ctx: ServiceContext, input: unknown): Promise<CompanyView> {
  const actor = authorize(ctx, 'company:manage');
  const { id, status } = parseInput(orgStatusSchema, input);
  const doc = await Company.findByIdAndUpdate(id, { $set: { status } }, { returnDocument: 'after' }).lean();
  if (!doc) throw notFound('Company not found.');
  // Suspending a company immediately ends its recruiters' sessions.
  await User.updateMany({ companyId: doc._id }, { $inc: { sessionVersion: 1 } });
  await recordAudit(actor, {
    action: 'COMPANY_STATUS_CHANGED',
    targetType: 'Company',
    targetId: id,
    summary: `Company "${doc.name}" ${status === 'ACTIVE' ? 'reactivated' : 'suspended'}`,
    metadata: { status },
  });
  return companyView(doc);
}

export async function authorizeCompanyEmail(ctx: ServiceContext, companyId: string, input: unknown): Promise<void> {
  const actor = authorize(ctx, 'company:manage');
  const id = parseInput(objectIdSchema, companyId);
  const { email } = parseInput(authorizedEmailSchema, input);
  const company = await Company.findById(id, { name: 1, status: 1 }).lean();
  if (!company) throw notFound('Company not found.');
  await assertEmailUnclaimed(email);
  try {
    await Company.updateOne({ _id: id }, { $push: { authorizedEmails: { email, addedBy: actor.id, addedAt: ctx.now } } });
  } catch (err) {
    if (isDuplicateKeyError(err)) throw conflict(`${email} is already authorized for another company.`);
    throw err;
  }
  if (company.status === 'ACTIVE') await grantEmailRole(email, 'RECRUITER', id);
  await recordAudit(actor, {
    action: 'COMPANY_EMAIL_AUTHORIZED',
    targetType: 'Company',
    targetId: id,
    summary: `${email} authorized as a recruiter for "${company.name}"`,
    metadata: { email },
  });
}

export async function revokeCompanyEmail(ctx: ServiceContext, companyId: string, input: unknown): Promise<void> {
  const actor = authorize(ctx, 'company:manage');
  const id = parseInput(objectIdSchema, companyId);
  const { email } = parseInput(authorizedEmailSchema, input);
  const r = await Company.findOneAndUpdate({ _id: id, 'authorizedEmails.email': email }, { $pull: { authorizedEmails: { email } } }, { projection: { name: 1 } }).lean();
  if (!r) throw notFound('That email is not authorized for this company.');
  const revoked = await revokeEmailRole({ email, role: 'RECRUITER', companyId: oid(id) });
  await recordAudit(actor, {
    action: 'COMPANY_EMAIL_REVOKED',
    targetType: 'Company',
    targetId: id,
    summary: `${email} removed from "${r.name}"${revoked ? ' (recruiter access revoked)' : ''}`,
    metadata: { email, revokedUsers: revoked },
  });
}

// ---------------------------------------------------------------------------
// Company (Recruiter, own company only)
// ---------------------------------------------------------------------------

export async function getOwnCompany(ctx: ServiceContext) {
  const actor = authorize(ctx, 'company:view-own');
  const companyId = requireCompanyId(actor);
  const c = await Company.findById(companyId).lean();
  if (!c) throw notFound('Company not found.');
  const teammates = await User.find({ companyId: c._id, role: 'RECRUITER' }, { name: 1, email: 1 }).lean();
  return {
    company: companyView(c),
    recruiters: teammates.map((t) => ({ id: t._id.toString(), name: t.name, email: t.email })),
  };
}

/** Throws unless the recruiter's company is active. Used by every recruiter mutation. */
export async function assertCompanyActive(companyId: string): Promise<{ name: string }> {
  const c = await Company.findById(companyId, { name: 1, status: 1 }).lean();
  if (!c) throw notFound('Company not found.');
  if (c.status !== 'ACTIVE') throw forbidden("Your company's access has been suspended by the platform owner.");
  return { name: c.name };
}

// ---------------------------------------------------------------------------
// Career offices (Owner)
// ---------------------------------------------------------------------------

export async function listCareerOffices(
  ctx: ServiceContext,
  opts: { q?: string; status?: OrgStatus; page?: number } = {},
): Promise<Page<CareerOfficeView & { pendingCount: number }>> {
  authorize(ctx, 'career-office:manage');
  const filter: Record<string, unknown> = {};
  if (opts.q) filter.name = { $regex: escapeRegExp(opts.q.slice(0, 80)), $options: 'i' };
  if (opts.status) filter.status = opts.status;
  const { page, pageSize, skip } = pageArgs(opts.page, 20);
  const [docs, total] = await Promise.all([
    CareerOffice.find(filter).sort({ name: 1 }).skip(skip).limit(pageSize).lean(),
    CareerOffice.countDocuments(filter),
  ]);
  const pending = await Internship.aggregate<{ _id: unknown; n: number }>([
    { $match: { careerOfficeId: { $in: docs.map((d) => d._id) }, status: 'PENDING' } },
    { $group: { _id: '$careerOfficeId', n: { $sum: 1 } } },
  ]);
  const pc = new Map(pending.map((p) => [String(p._id), p.n]));
  return toPage(docs.map((d) => ({ ...careerOfficeView(d), pendingCount: pc.get(d._id.toString()) ?? 0 })), total, page, pageSize);
}

/** Active offices a recruiter can submit a posting to. */
export async function listActiveCareerOffices(): Promise<{ id: string; name: string; university: string }[]> {
  const docs = await CareerOffice.find({ status: 'ACTIVE' }, { name: 1, university: 1 }).sort({ name: 1 }).limit(200).lean();
  return docs.map((d) => ({ id: d._id.toString(), name: d.name, university: d.university }));
}

export async function getCareerOfficeDetail(ctx: ServiceContext, officeId: string) {
  authorize(ctx, 'career-office:manage');
  const id = parseInput(objectIdSchema, officeId);
  const o = await CareerOffice.findById(id).lean();
  if (!o) throw notFound('Career office not found.');
  const [emails, counts] = await Promise.all([
    emailsWithUsers(o.adminEmails ?? []),
    Internship.aggregate<{ _id: string; n: number }>([{ $match: { careerOfficeId: o._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  return {
    office: careerOfficeView(o),
    adminEmails: emails,
    postingCounts: Object.fromEntries(counts.map((c) => [c._id, c.n])) as Record<string, number>,
  };
}

export async function getOwnCareerOffice(ctx: ServiceContext) {
  const actor = authorize(ctx, 'internship:review');
  if (!actor.careerOfficeId) return null;
  const o = await CareerOffice.findById(actor.careerOfficeId).lean();
  return o ? careerOfficeView(o) : null;
}

export async function createCareerOffice(ctx: ServiceContext, input: unknown): Promise<CareerOfficeView> {
  const actor = authorize(ctx, 'career-office:manage');
  const data = parseInput(careerOfficeSchema, input);
  const doc = await CareerOffice.create({ ...data, createdBy: actor.id });
  await recordAudit(actor, {
    action: 'CAREER_OFFICE_CREATED',
    targetType: 'CareerOffice',
    targetId: doc._id.toString(),
    summary: `Career office "${doc.name}" created`,
  });
  return careerOfficeView(doc.toObject());
}

export async function updateCareerOffice(ctx: ServiceContext, officeId: string, input: unknown): Promise<CareerOfficeView> {
  const actor = authorize(ctx, 'career-office:manage');
  const id = parseInput(objectIdSchema, officeId);
  const data = parseInput(careerOfficeSchema, input);
  const doc = await CareerOffice.findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after', runValidators: true }).lean();
  if (!doc) throw notFound('Career office not found.');
  await recordAudit(actor, { action: 'CAREER_OFFICE_UPDATED', targetType: 'CareerOffice', targetId: id, summary: `Career office "${doc.name}" updated` });
  return careerOfficeView(doc);
}

export async function setCareerOfficeStatus(ctx: ServiceContext, input: unknown): Promise<CareerOfficeView> {
  const actor = authorize(ctx, 'career-office:manage');
  const { id, status } = parseInput(orgStatusSchema, input);
  const doc = await CareerOffice.findByIdAndUpdate(id, { $set: { status } }, { returnDocument: 'after' }).lean();
  if (!doc) throw notFound('Career office not found.');
  await User.updateMany({ careerOfficeId: doc._id }, { $inc: { sessionVersion: 1 } });
  await recordAudit(actor, {
    action: 'CAREER_OFFICE_STATUS_CHANGED',
    targetType: 'CareerOffice',
    targetId: id,
    summary: `Career office "${doc.name}" ${status === 'ACTIVE' ? 'activated' : 'deactivated'}`,
    metadata: { status },
  });
  return careerOfficeView(doc);
}

export async function authorizeCareerOfficeEmail(ctx: ServiceContext, officeId: string, input: unknown): Promise<void> {
  const actor = authorize(ctx, 'career-office:manage');
  const id = parseInput(objectIdSchema, officeId);
  const { email } = parseInput(authorizedEmailSchema, input);
  const office = await CareerOffice.findById(id, { name: 1, status: 1 }).lean();
  if (!office) throw notFound('Career office not found.');
  await assertEmailUnclaimed(email);
  try {
    await CareerOffice.updateOne({ _id: id }, { $push: { adminEmails: { email, addedBy: actor.id, addedAt: ctx.now } } });
  } catch (err) {
    if (isDuplicateKeyError(err)) throw conflict(`${email} already administers another career office.`);
    throw err;
  }
  if (office.status === 'ACTIVE') await grantEmailRole(email, 'CAREER_OFFICE', id);
  await recordAudit(actor, {
    action: 'CAREER_OFFICE_EMAIL_AUTHORIZED',
    targetType: 'CareerOffice',
    targetId: id,
    summary: `${email} assigned as administrator of "${office.name}"`,
    metadata: { email },
  });
}

export async function revokeCareerOfficeEmail(ctx: ServiceContext, officeId: string, input: unknown): Promise<void> {
  const actor = authorize(ctx, 'career-office:manage');
  const id = parseInput(objectIdSchema, officeId);
  const { email } = parseInput(authorizedEmailSchema, input);
  const r = await CareerOffice.findOneAndUpdate({ _id: id, 'adminEmails.email': email }, { $pull: { adminEmails: { email } } }, { projection: { name: 1 } }).lean();
  if (!r) throw notFound('That email is not an administrator of this office.');
  const revoked = await revokeEmailRole({ email, role: 'CAREER_OFFICE', careerOfficeId: oid(id) });
  await recordAudit(actor, {
    action: 'CAREER_OFFICE_EMAIL_REVOKED',
    targetType: 'CareerOffice',
    targetId: id,
    summary: `${email} removed as administrator of "${r.name}"`,
    metadata: { email, revokedUsers: revoked },
  });
}

/** Throws unless the career office is active. Used by every review mutation. */
export async function assertCareerOfficeActive(officeId: string): Promise<void> {
  const o = await CareerOffice.findById(officeId, { status: 1 }).lean();
  if (!o || o.status !== 'ACTIVE') throw forbidden('Your career office is inactive. Contact the platform owner.');
}
