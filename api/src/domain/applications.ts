import {
  APPLICATION_STATUSES,
  allowedNextStatuses,
  applySchema,
  assertTransition,
  conflict,
  DomainError,
  escapeRegExp,
  isApplicationWindowOpen,
  notFound,
  objectIdSchema,
  statusUpdateSchema,
  type ApplicationStatus,
} from '@ijb/shared';
import { Application, Company, Internship, isDuplicateKeyError, User } from '@ijb/api/database';
import { recordAudit } from './audit';
import { authorize, requireCompanyId, type ServiceContext } from './context';
import { assertCompanyActive } from './organizations';
import { consumeRateLimit, RATE_LIMITS } from './rate-limit';
import { iso, oid, pageArgs, parseInput, toPage, type Page } from './util';

export interface StatusChangeView {
  from: ApplicationStatus | null;
  to: ApplicationStatus;
  changedByRole: string;
  note: string | null;
  at: string;
}

export interface ApplicationView {
  id: string;
  status: ApplicationStatus;
  cvUrl: string;
  appliedAt: string;
  updatedAt: string;
  internship: { id: string; title: string; deadlineDate: string; location: string };
  company: { id: string; name: string; logoUrl: string | null };
  /** Only exposed to the recruiter of the company and to the Owner. */
  student?: { id: string; name: string; university: string | null; email?: string };
  history: StatusChangeView[];
  allowedNext: ApplicationStatus[];
  /** The latest note left for the student (e.g. a rejection reason). */
  latestNote: string | null;
}

type Lean = {
  _id: unknown;
  status: string;
  cvUrl: string;
  appliedAt: Date;
  updatedAt: Date;
  internshipId: { _id: unknown; title: string; deadlineDate: string; location: string } | null;
  companyId: { _id: unknown; name: string; logoUrl?: string | null } | null;
  studentId: { _id: unknown; name: string; university?: string | null; email?: string } | null;
  statusHistory: { from?: string | null; to: string; changedByRole: string; note?: string | null; at: Date }[];
};

function view(doc: Lean, opts: { includeStudent: boolean; includeEmail?: boolean }): ApplicationView {
  const history = (doc.statusHistory ?? []).map((h) => ({
    from: (h.from ?? null) as ApplicationStatus | null,
    to: h.to as ApplicationStatus,
    changedByRole: h.changedByRole,
    note: h.note ?? null,
    at: h.at.toISOString(),
  }));
  const status = doc.status as ApplicationStatus;
  return {
    id: String(doc._id),
    status,
    cvUrl: doc.cvUrl,
    appliedAt: doc.appliedAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    internship: {
      id: doc.internshipId ? String(doc.internshipId._id) : '',
      title: doc.internshipId?.title ?? 'Removed internship',
      deadlineDate: doc.internshipId?.deadlineDate ?? '',
      location: doc.internshipId?.location ?? '',
    },
    company: {
      id: doc.companyId ? String(doc.companyId._id) : '',
      name: doc.companyId?.name ?? 'Unknown company',
      logoUrl: doc.companyId?.logoUrl ?? null,
    },
    ...(opts.includeStudent && doc.studentId
      ? {
          student: {
            id: String(doc.studentId._id),
            name: doc.studentId.name,
            university: doc.studentId.university ?? null,
            ...(opts.includeEmail && doc.studentId.email ? { email: doc.studentId.email } : {}),
          },
        }
      : {}),
    history,
    allowedNext: allowedNextStatuses(status),
    latestNote: [...history].reverse().find((h) => h.note)?.note ?? null,
  };
}

const populate = (includeStudentEmail: boolean) => [
  { path: 'internshipId', select: 'title deadlineDate location' },
  { path: 'companyId', select: 'name logoUrl' },
  { path: 'studentId', select: includeStudentEmail ? 'name university email' : 'name university' },
];

// ---------------------------------------------------------------------------
// Student (IJB-19, IJB-20, IJB-21, IJB-22)
// ---------------------------------------------------------------------------

export const DUPLICATE_APPLICATION_MESSAGE = 'You have already applied to this internship.';
export const DEADLINE_CLOSED_MESSAGE = 'Applications for this internship are closed.';

export async function applyToInternship(ctx: ServiceContext, input: unknown): Promise<ApplicationView> {
  const actor = authorize(ctx, 'application:apply');
  await consumeRateLimit('apply', actor.id, { ...RATE_LIMITS.apply, now: ctx.now });
  const data = parseInput(applySchema, input);

  const internship = await Internship.findOne(
    { _id: data.internshipId, status: 'APPROVED' },
    { companyId: 1, deadlineAt: 1, isOpen: 1, title: 1 },
  ).lean();
  if (!internship) throw notFound('Internship not found.');
  const company = await Company.findById(internship.companyId, { status: 1 }).lean();
  if (!company || company.status !== 'ACTIVE') throw notFound('Internship not found.');

  // IJB-21: authoritative deadline check on the server (end of the deadline day, platform timezone).
  if (!internship.isOpen || !isApplicationWindowOpen(internship.deadlineAt, ctx.now)) {
    throw new DomainError('VALIDATION', DEADLINE_CLOSED_MESSAGE);
  }

  let created;
  try {
    created = await Application.create({
      studentId: actor.id,
      internshipId: internship._id,
      companyId: internship.companyId,
      cvUrl: data.cvUrl,
      status: 'APPLIED',
      appliedAt: ctx.now,
      statusHistory: [{ from: null, to: 'APPLIED', changedBy: actor.id, changedByRole: actor.role, at: ctx.now }],
    });
  } catch (err) {
    // IJB-20: the unique (studentId, internshipId) index is the source of truth, even under races.
    if (isDuplicateKeyError(err)) throw conflict(DUPLICATE_APPLICATION_MESSAGE);
    throw err;
  }

  await Promise.all([
    Internship.updateOne({ _id: internship._id }, { $inc: { applicationCount: 1 } }),
    User.updateOne({ _id: actor.id }, { $set: { defaultCvUrl: data.cvUrl } }),
    recordAudit(actor, {
      action: 'APPLICATION_SUBMITTED',
      targetType: 'Application',
      targetId: created._id.toString(),
      summary: `Applied to "${internship.title}"`,
      metadata: { internshipId: String(internship._id) },
    }),
  ]);
  return getMyApplication(ctx, created._id.toString());
}

export async function listMyApplications(
  ctx: ServiceContext,
  opts: { status?: ApplicationStatus; page?: number } = {},
): Promise<Page<ApplicationView> & { counts: Record<ApplicationStatus, number> }> {
  const actor = authorize(ctx, 'application:view-own');
  const filter: Record<string, unknown> = { studentId: oid(actor.id) };
  if (opts.status) filter.status = opts.status;
  const { page, pageSize, skip } = pageArgs(opts.page, 20);
  const [docs, total, grouped] = await Promise.all([
    Application.find(filter).sort({ appliedAt: -1 }).skip(skip).limit(pageSize).populate(populate(false)).lean(),
    Application.countDocuments(filter),
    Application.aggregate<{ _id: ApplicationStatus; n: number }>([
      { $match: { studentId: oid(actor.id) } },
      { $group: { _id: '$status', n: { $sum: 1 } } },
    ]),
  ]);
  const counts = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatus, number>;
  for (const g of grouped) counts[g._id] = g.n;
  return {
    ...toPage((docs as unknown as Lean[]).map((d) => view(d, { includeStudent: false })), total, page, pageSize),
    counts,
  };
}

export async function getMyApplication(ctx: ServiceContext, applicationId: string): Promise<ApplicationView> {
  const actor = authorize(ctx, 'application:view-own');
  const id = parseInput(objectIdSchema, applicationId);
  // Scoped by studentId: another student's application id simply does not exist for this user.
  const doc = await Application.findOne({ _id: id, studentId: actor.id }).populate(populate(false)).lean();
  if (!doc) throw notFound('Application not found.');
  return view(doc as unknown as Lean, { includeStudent: false });
}

/** Which internships has this student applied to? Used to show "Applied" on listings. */
export async function myApplicationFor(ctx: ServiceContext, internshipId: string): Promise<{ id: string; status: ApplicationStatus } | null> {
  if (!ctx.actor || ctx.actor.role !== 'STUDENT') return null;
  const r = objectIdSchema.safeParse(internshipId);
  if (!r.success) return null;
  const doc = await Application.findOne({ studentId: ctx.actor.id, internshipId: r.data }, { status: 1 }).lean();
  return doc ? { id: doc._id.toString(), status: doc.status as ApplicationStatus } : null;
}

// ---------------------------------------------------------------------------
// Recruiter (IJB-23, IJB-24, IJB-25)
// ---------------------------------------------------------------------------

export async function listCompanyApplications(
  ctx: ServiceContext,
  opts: { internshipId?: string; status?: ApplicationStatus; page?: number } = {},
): Promise<Page<ApplicationView>> {
  const actor = authorize(ctx, 'application:view-company');
  const companyId = requireCompanyId(actor);
  const filter: Record<string, unknown> = { companyId: oid(companyId) };
  if (opts.internshipId) {
    const r = objectIdSchema.safeParse(opts.internshipId);
    if (!r.success) throw notFound('Internship not found.');
    // The internship must belong to the recruiter's company.
    if (!(await Internship.exists({ _id: r.data, companyId }))) throw notFound('Internship not found.');
    filter.internshipId = oid(r.data);
  }
  if (opts.status) filter.status = opts.status;
  const { page, pageSize, skip } = pageArgs(opts.page, 25);
  const [docs, total] = await Promise.all([
    Application.find(filter).sort({ appliedAt: -1 }).skip(skip).limit(pageSize).populate(populate(false)).lean(),
    Application.countDocuments(filter),
  ]);
  return toPage((docs as unknown as Lean[]).map((d) => view(d, { includeStudent: true })), total, page, pageSize);
}

export async function getCompanyApplication(ctx: ServiceContext, applicationId: string): Promise<ApplicationView> {
  const actor = authorize(ctx, 'application:view-company');
  const companyId = requireCompanyId(actor);
  const id = parseInput(objectIdSchema, applicationId);
  const doc = await Application.findOne({ _id: id, companyId }).populate(populate(false)).lean();
  if (!doc) throw notFound('Application not found.');
  return view(doc as unknown as Lean, { includeStudent: true });
}

export async function updateApplicationStatus(ctx: ServiceContext, input: unknown): Promise<ApplicationView> {
  const actor = authorize(ctx, 'application:update-status');
  const companyId = requireCompanyId(actor);
  await assertCompanyActive(companyId);
  await consumeRateLimit('status', actor.id, { ...RATE_LIMITS.statusUpdate, now: ctx.now });
  const data = parseInput(statusUpdateSchema, input);

  const current = await Application.findOne({ _id: data.applicationId, companyId }, { status: 1 }).lean();
  if (!current) throw notFound('Application not found.'); // other companies' applications are invisible
  const from = current.status as ApplicationStatus;
  assertTransition(from, data.to); // IJB-25

  // Atomic compare-and-set on the status: a concurrent change makes this match nothing.
  const updated = await Application.findOneAndUpdate(
    { _id: data.applicationId, companyId, status: from },
    {
      $set: { status: data.to },
      $push: {
        statusHistory: { from, to: data.to, changedBy: actor.id, changedByRole: actor.role, note: data.note || null, at: ctx.now },
      },
    },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw conflict('This application was just updated by someone else. Refresh and try again.');

  await recordAudit(actor, {
    action: 'APPLICATION_STATUS_CHANGED',
    targetType: 'Application',
    targetId: data.applicationId,
    summary: `Application moved ${from} -> ${data.to}`,
    metadata: { from, to: data.to, ...(data.note ? { note: data.note } : {}) },
  });
  return getCompanyApplication(ctx, data.applicationId);
}

// ---------------------------------------------------------------------------
// Owner
// ---------------------------------------------------------------------------

export async function listAllApplications(
  ctx: ServiceContext,
  opts: { companyId?: string; internshipId?: string; student?: string; status?: ApplicationStatus; page?: number } = {},
): Promise<Page<ApplicationView>> {
  authorize(ctx, 'application:view-all');
  const filter: Record<string, unknown> = {};
  const isId = (v?: string) => !!v && /^[a-f0-9]{24}$/i.test(v);
  if (isId(opts.companyId)) filter.companyId = oid(opts.companyId!);
  if (isId(opts.internshipId)) filter.internshipId = oid(opts.internshipId!);
  if (opts.status && (APPLICATION_STATUSES as readonly string[]).includes(opts.status)) filter.status = opts.status;
  if (opts.student) {
    const rx = { $regex: escapeRegExp(opts.student.slice(0, 80)), $options: 'i' };
    const students = await User.find({ role: 'STUDENT', $or: [{ name: rx }, { email: rx }] }, { _id: 1 }).limit(200).lean();
    filter.studentId = { $in: students.map((s) => s._id) };
  }
  const { page, pageSize, skip } = pageArgs(opts.page, 25);
  const [docs, total] = await Promise.all([
    Application.find(filter).sort({ appliedAt: -1 }).skip(skip).limit(pageSize).populate(populate(true)).lean(),
    Application.countDocuments(filter),
  ]);
  return toPage((docs as unknown as Lean[]).map((d) => view(d, { includeStudent: true, includeEmail: true })), total, page, pageSize);
}

export async function getApplicationAsOwner(ctx: ServiceContext, applicationId: string): Promise<ApplicationView> {
  authorize(ctx, 'application:view-all');
  const id = parseInput(objectIdSchema, applicationId);
  const doc = await Application.findById(id).populate(populate(true)).lean();
  if (!doc) throw notFound('Application not found.');
  return view(doc as unknown as Lean, { includeStudent: true, includeEmail: true });
}

export { iso };
