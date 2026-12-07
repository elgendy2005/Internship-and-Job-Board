import {
  conflict,
  daysUntilDeadline,
  endOfDayInZone,
  escapeRegExp,
  forbidden,
  internshipSearchSchema,
  isApplicationWindowOpen,
  makeInternshipSchema,
  notFound,
  objectIdSchema,
  PAGE_SIZE,
  reviewDecisionSchema,
  validation,
  type CompensationPeriod,
  type InternshipStatus,
  type InternshipType,
  type WorkArrangement,
} from '@ijb/shared';
import { CareerOffice, Company, Internship, type InternshipDoc } from '@ijb/api/database';
import { recordAudit } from './audit';
import { authorize, requireCareerOfficeId, requireCompanyId, type ServiceContext } from './context';
import { assertCareerOfficeActive, assertCompanyActive } from './organizations';
import { iso, oid, pageArgs, parseInput, toPage, type Page } from './util';

export interface ReviewEventView {
  decision: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'RESUBMITTED';
  reason: string | null;
  actorRole: string;
  at: string;
}

export interface InternshipView {
  id: string;
  title: string;
  description: string;
  company: { id: string; name: string; logoUrl: string | null; website: string | null; industry: string | null };
  careerOffice: { id: string; name: string } | null;
  location: string;
  workArrangement: WorkArrangement;
  type: InternshipType;
  skills: string[];
  qualifications: string[];
  requirements: string;
  durationWeeks: number;
  positions: number;
  deadlineDate: string;
  deadlineAt: string;
  compensation: { amount: number; currency: string; period: CompensationPeriod } | null;
  links: { label: string; url: string }[];
  status: InternshipStatus;
  rejectionReason: string | null;
  isOpen: boolean;
  /** Approved, open, and before the deadline at the time of the request. */
  acceptingApplications: boolean;
  deadlinePassed: boolean;
  /** Whole days until the deadline day ends (0 on the last day, -1 once passed), at request time. */
  daysLeft: number;
  applicationCount: number;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  reviewHistory?: ReviewEventView[];
}

type Populated = Omit<InternshipDoc, 'companyId' | 'careerOfficeId'> & {
  companyId: { _id: unknown; name: string; logoUrl?: string | null; website?: string | null; industry?: string | null } | null;
  careerOfficeId: { _id: unknown; name: string } | null;
};

function view(doc: Populated, now: Date, withHistory = false): InternshipView {
  const deadlinePassed = !isApplicationWindowOpen(doc.deadlineAt, now);
  return {
    id: String(doc._id),
    title: doc.title,
    description: doc.description,
    company: {
      id: doc.companyId ? String(doc.companyId._id) : '',
      name: doc.companyId?.name ?? 'Unknown company',
      logoUrl: doc.companyId?.logoUrl ?? null,
      website: doc.companyId?.website ?? null,
      industry: doc.companyId?.industry ?? null,
    },
    careerOffice: doc.careerOfficeId ? { id: String(doc.careerOfficeId._id), name: doc.careerOfficeId.name } : null,
    location: doc.location,
    workArrangement: doc.workArrangement as WorkArrangement,
    type: doc.type as InternshipType,
    skills: doc.skills ?? [],
    qualifications: doc.qualifications ?? [],
    requirements: doc.requirements ?? '',
    durationWeeks: doc.durationWeeks,
    positions: doc.positions,
    deadlineDate: doc.deadlineDate,
    deadlineAt: doc.deadlineAt.toISOString(),
    compensation: doc.compensation
      ? { amount: doc.compensation.amount, currency: doc.compensation.currency, period: doc.compensation.period as CompensationPeriod }
      : null,
    links: (doc.links ?? []).map((l) => ({ label: l.label, url: l.url })),
    status: doc.status as InternshipStatus,
    rejectionReason: doc.rejectionReason ?? null,
    isOpen: doc.isOpen,
    acceptingApplications: doc.status === 'APPROVED' && doc.isOpen && !deadlinePassed,
    deadlinePassed,
    daysLeft: daysUntilDeadline(doc.deadlineAt, now),
    applicationCount: doc.applicationCount ?? 0,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    reviewedAt: iso(doc.reviewedAt),
    ...(withHistory
      ? {
          reviewHistory: (doc.reviewHistory ?? []).map((h) => ({
            decision: h.decision as ReviewEventView['decision'],
            reason: h.reason ?? null,
            actorRole: h.actorRole,
            at: h.at.toISOString(),
          })),
        }
      : {}),
  };
}

const POPULATE = [
  { path: 'companyId', select: 'name logoUrl website industry status' },
  { path: 'careerOfficeId', select: 'name' },
] as const;

async function findPopulated(filter: Record<string, unknown>) {
  return (await Internship.findOne(filter).populate([...POPULATE]).lean()) as unknown as Populated | null;
}

async function assertOfficeIsActive(careerOfficeId: string) {
  const office = await CareerOffice.findById(careerOfficeId, { status: 1 }).lean();
  if (!office || office.status !== 'ACTIVE') {
    throw validation('Please correct the highlighted fields.', { careerOfficeId: ['Choose an active career office.'] });
  }
}

// ---------------------------------------------------------------------------
// Recruiter: create / edit / close (IJB-6, IJB-7)
// ---------------------------------------------------------------------------

export async function createInternship(ctx: ServiceContext, input: unknown): Promise<InternshipView> {
  const actor = authorize(ctx, 'internship:create');
  const companyId = requireCompanyId(actor);
  const company = await assertCompanyActive(companyId);
  const data = parseInput(makeInternshipSchema({ now: ctx.now, timeZone: ctx.timeZone }), input);
  await assertOfficeIsActive(data.careerOfficeId);

  const doc = await Internship.create({
    ...data,
    compensation: data.compensation ?? null,
    companyId,
    createdBy: actor.id,
    deadlineAt: endOfDayInZone(data.deadlineDate, ctx.timeZone),
    status: 'PENDING', // IJB-6: every new posting starts PENDING, whatever the client sends
    reviewHistory: [{ decision: 'SUBMITTED', actorId: actor.id, actorRole: actor.role, at: ctx.now }],
  });
  await recordAudit(actor, {
    action: 'INTERNSHIP_CREATED',
    targetType: 'Internship',
    targetId: doc._id.toString(),
    summary: `"${doc.title}" submitted for review by ${company.name}`,
  });
  return view((await findPopulated({ _id: doc._id }))!, ctx.now, true);
}

export async function updateInternship(ctx: ServiceContext, internshipId: string, input: unknown): Promise<InternshipView> {
  const actor = authorize(ctx, 'internship:edit-own');
  const companyId = requireCompanyId(actor);
  await assertCompanyActive(companyId);
  const id = parseInput(objectIdSchema, internshipId);
  const existing = await Internship.findOne({ _id: id, companyId }, { status: 1, title: 1 }).lean();
  if (!existing) throw notFound('Internship not found.'); // also covers other companies' postings (no IDOR)

  const data = parseInput(makeInternshipSchema({ now: ctx.now, timeZone: ctx.timeZone }), input);
  await assertOfficeIsActive(data.careerOfficeId);

  // Editing a reviewed posting sends it back for review. The history is preserved.
  const resubmit = existing.status !== 'PENDING';
  const update: Record<string, unknown> = {
    $set: {
      ...data,
      compensation: data.compensation ?? null,
      deadlineAt: endOfDayInZone(data.deadlineDate, ctx.timeZone),
      skillsNormalized: data.skills.map((s) => s.toLowerCase()),
      ...(resubmit ? { status: 'PENDING', rejectionReason: null, reviewedBy: null, reviewedAt: null } : {}),
    },
    ...(resubmit
      ? { $push: { reviewHistory: { decision: 'RESUBMITTED', actorId: actor.id, actorRole: actor.role, at: ctx.now } } }
      : {}),
  };
  await Internship.updateOne({ _id: id, companyId }, update, { runValidators: true });
  await recordAudit(actor, {
    action: 'INTERNSHIP_UPDATED',
    targetType: 'Internship',
    targetId: id,
    summary: `"${data.title}" edited${resubmit ? ' and resubmitted for review' : ''}`,
    metadata: { previousStatus: existing.status },
  });
  return view((await findPopulated({ _id: id }))!, ctx.now, true);
}

export async function setInternshipOpen(ctx: ServiceContext, internshipId: string, isOpen: boolean): Promise<void> {
  const actor = authorize(ctx, 'internship:edit-own');
  const companyId = requireCompanyId(actor);
  await assertCompanyActive(companyId);
  const id = parseInput(objectIdSchema, internshipId);
  const doc = await Internship.findOneAndUpdate({ _id: id, companyId }, { $set: { isOpen } }, { projection: { title: 1 } }).lean();
  if (!doc) throw notFound('Internship not found.');
  await recordAudit(actor, {
    action: 'INTERNSHIP_CLOSED',
    targetType: 'Internship',
    targetId: id,
    summary: `"${doc.title}" ${isOpen ? 'reopened' : 'closed'} for applications`,
    metadata: { isOpen },
  });
}

export async function listCompanyInternships(
  ctx: ServiceContext,
  opts: { status?: InternshipStatus; page?: number } = {},
): Promise<Page<InternshipView>> {
  const actor = authorize(ctx, 'internship:edit-own');
  const companyId = requireCompanyId(actor);
  const filter: Record<string, unknown> = { companyId: oid(companyId) };
  if (opts.status) filter.status = opts.status;
  const { page, pageSize, skip } = pageArgs(opts.page, 20);
  const [docs, total] = await Promise.all([
    Internship.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize).populate([...POPULATE]).lean(),
    Internship.countDocuments(filter),
  ]);
  return toPage((docs as unknown as Populated[]).map((d) => view(d, ctx.now)), total, page, pageSize);
}

export async function getCompanyInternship(ctx: ServiceContext, internshipId: string): Promise<InternshipView> {
  const actor = authorize(ctx, 'internship:edit-own');
  const companyId = requireCompanyId(actor);
  const id = parseInput(objectIdSchema, internshipId);
  const doc = await findPopulated({ _id: id, companyId });
  if (!doc) throw notFound('Internship not found.');
  return view(doc, ctx.now, true);
}

// ---------------------------------------------------------------------------
// Career Office review (IJB-11, IJB-15)
// ---------------------------------------------------------------------------

/** Scope filter for reviewers: a career office admin only sees their own office. */
function reviewScope(ctx: ServiceContext): Record<string, unknown> {
  const actor = authorize(ctx, 'internship:review');
  if (actor.role === 'OWNER') return {};
  return { careerOfficeId: oid(requireCareerOfficeId(actor)) };
}

export async function listPendingInternships(ctx: ServiceContext, opts: { page?: number } = {}): Promise<Page<InternshipView>> {
  const scope = reviewScope(ctx);
  const filter = { ...scope, status: 'PENDING' as const };
  const { page, pageSize, skip } = pageArgs(opts.page, 20);
  const [docs, total] = await Promise.all([
    Internship.find(filter).sort({ createdAt: 1 }).skip(skip).limit(pageSize).populate([...POPULATE]).lean(), // oldest first
    Internship.countDocuments(filter),
  ]);
  return toPage((docs as unknown as Populated[]).map((d) => view(d, ctx.now)), total, page, pageSize);
}

export async function listReviewedInternships(
  ctx: ServiceContext,
  opts: { status?: 'APPROVED' | 'REJECTED'; page?: number } = {},
): Promise<Page<InternshipView>> {
  const scope = reviewScope(ctx);
  const filter: Record<string, unknown> = { ...scope, status: opts.status ?? { $in: ['APPROVED', 'REJECTED'] } };
  const { page, pageSize, skip } = pageArgs(opts.page, 20);
  const [docs, total] = await Promise.all([
    Internship.find(filter).sort({ reviewedAt: -1 }).skip(skip).limit(pageSize).populate([...POPULATE]).lean(),
    Internship.countDocuments(filter),
  ]);
  return toPage((docs as unknown as Populated[]).map((d) => view(d, ctx.now, true)), total, page, pageSize);
}

export async function getInternshipForReview(ctx: ServiceContext, internshipId: string): Promise<InternshipView> {
  const scope = reviewScope(ctx);
  const id = parseInput(objectIdSchema, internshipId);
  const doc = await findPopulated({ _id: id, ...scope });
  if (!doc) throw notFound('Internship not found.');
  return view(doc, ctx.now, true);
}

export async function reviewInternship(ctx: ServiceContext, input: unknown): Promise<InternshipView> {
  const actor = authorize(ctx, 'internship:review');
  const data = parseInput(reviewDecisionSchema, input);
  const scope = reviewScope(ctx);
  if (actor.role === 'CAREER_OFFICE') await assertCareerOfficeActive(requireCareerOfficeId(actor));

  const approved = data.decision === 'APPROVE';
  const reason = data.reason?.trim() || null;
  // Atomic: only a PENDING posting in the reviewer's scope can be decided, exactly once.
  const updated = await Internship.findOneAndUpdate(
    { _id: data.internshipId, status: 'PENDING', ...scope },
    {
      $set: {
        status: approved ? 'APPROVED' : 'REJECTED',
        rejectionReason: approved ? null : reason,
        reviewedBy: actor.id,
        reviewedAt: ctx.now,
      },
      $push: {
        reviewHistory: { decision: approved ? 'APPROVED' : 'REJECTED', reason, actorId: actor.id, actorRole: actor.role, at: ctx.now },
      },
    },
    { returnDocument: 'after' },
  ).lean();

  if (!updated) {
    const existing = await Internship.findById(data.internshipId, { status: 1, careerOfficeId: 1 }).lean();
    if (!existing) throw notFound('Internship not found.');
    if (actor.role === 'CAREER_OFFICE' && String(existing.careerOfficeId) !== actor.careerOfficeId) {
      throw notFound('Internship not found.'); // do not reveal other offices' postings
    }
    throw conflict(`This posting has already been ${String(existing.status).toLowerCase()}.`);
  }

  await recordAudit(actor, {
    action: approved ? 'INTERNSHIP_APPROVED' : 'INTERNSHIP_REJECTED',
    targetType: 'Internship',
    targetId: data.internshipId,
    summary: `"${updated.title}" ${approved ? 'approved' : 'rejected'}`,
    metadata: reason ? { reason } : {},
  });
  return view((await findPopulated({ _id: data.internshipId }))!, ctx.now, true);
}

// ---------------------------------------------------------------------------
// Public discovery (IJB-8, IJB-9, IJB-10)
// ---------------------------------------------------------------------------

async function activeCompanyIds() {
  const docs = await Company.find({ status: 'ACTIVE' }, { _id: 1 }).limit(5000).lean();
  return docs.map((d) => d._id);
}

export async function searchInternships(
  rawParams: Record<string, string | string[] | undefined>,
  now: Date = new Date(),
): Promise<Page<InternshipView> & { params: ReturnType<typeof internshipSearchSchema.parse> }> {
  const flat = Object.fromEntries(Object.entries(rawParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  const params = internshipSearchSchema.parse(flat);

  const activeIds = await activeCompanyIds();
  const filter: Record<string, unknown> = {
    status: 'APPROVED',
    companyId: { $in: params.company ? activeIds.filter((id) => id.toString() === params.company) : activeIds },
  };
  if (params.q) filter.$text = { $search: params.q };
  if (params.location) filter.location = { $regex: escapeRegExp(params.location), $options: 'i' };
  if (params.type) filter.type = params.type;
  if (params.arrangement) filter.workArrangement = params.arrangement;
  if (params.skills.length) filter.skillsNormalized = { $all: params.skills.map((s) => s.toLowerCase()) };

  const sort: Record<string, 1 | -1> =
    params.sort === 'deadline' ? { deadlineAt: 1 } : params.sort === 'title' ? { title: 1 } : { createdAt: -1 };
  if (params.sort === 'deadline') filter.deadlineAt = { $gte: now }; // soonest still-open first

  const { page, pageSize, skip } = pageArgs(params.page, PAGE_SIZE);
  const [docs, total] = await Promise.all([
    Internship.find(filter).sort(sort).skip(skip).limit(pageSize).populate([...POPULATE]).lean(),
    Internship.countDocuments(filter),
  ]);
  return { ...toPage((docs as unknown as Populated[]).map((d) => view(d, now)), total, page, pageSize), params };
}

/** IJB-10: only approved postings of active companies are visible. Anything else is "not found". */
export async function getPublicInternship(internshipId: string, now: Date = new Date()): Promise<InternshipView> {
  const r = objectIdSchema.safeParse(internshipId);
  if (!r.success) throw notFound('Internship not found.');
  const doc = await findPopulated({ _id: r.data, status: 'APPROVED' });
  if (!doc || !doc.companyId || (doc.companyId as { status?: string }).status !== 'ACTIVE') {
    throw notFound('Internship not found.');
  }
  return view(doc, now);
}

export async function listFeaturedInternships(limit = 6, now: Date = new Date()): Promise<InternshipView[]> {
  const docs = await Internship.find({ status: 'APPROVED', isOpen: true, deadlineAt: { $gte: now }, companyId: { $in: await activeCompanyIds() } })
    .sort({ createdAt: -1 })
    .limit(Math.min(limit, 12))
    .populate([...POPULATE])
    .lean();
  return (docs as unknown as Populated[]).map((d) => view(d, now));
}

// ---------------------------------------------------------------------------
// Owner (all postings)
// ---------------------------------------------------------------------------

export async function listAllInternships(
  ctx: ServiceContext,
  opts: { status?: InternshipStatus; companyId?: string; q?: string; page?: number } = {},
): Promise<Page<InternshipView>> {
  authorize(ctx, 'internship:view-all');
  const filter: Record<string, unknown> = {};
  if (opts.status) filter.status = opts.status;
  if (opts.companyId && /^[a-f0-9]{24}$/i.test(opts.companyId)) filter.companyId = oid(opts.companyId);
  if (opts.q) filter.title = { $regex: escapeRegExp(opts.q.slice(0, 80)), $options: 'i' };
  const { page, pageSize, skip } = pageArgs(opts.page, 20);
  const [docs, total] = await Promise.all([
    Internship.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize).populate([...POPULATE]).lean(),
    Internship.countDocuments(filter),
  ]);
  return toPage((docs as unknown as Populated[]).map((d) => view(d, ctx.now)), total, page, pageSize);
}

export async function getInternshipAsOwner(ctx: ServiceContext, internshipId: string): Promise<InternshipView> {
  authorize(ctx, 'internship:view-all');
  const id = parseInput(objectIdSchema, internshipId);
  const doc = await findPopulated({ _id: id });
  if (!doc) throw notFound('Internship not found.');
  return view(doc, ctx.now, true);
}

export { forbidden };
