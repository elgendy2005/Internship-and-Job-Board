import {
  APPLICATION_STATUSES,
  LABELS,
  notFound,
  objectIdSchema,
  STORIES,
  todayInZone,
  type ActivityItem,
  type ApplicationStatus,
  type ChangelogEntryView,
  type InternshipView,
  type InternshipViewerState,
  type JourneyData,
  type JourneyStats,
  type Page,
  type PublicStats,
  type StudentStats,
} from '@ijb/shared';
import { Application, AuditLog, CareerOffice, Company, Internship, SavedInternship } from '@ijb/api/database';
import { getPublishedEntry, listPublishedEntries, listTeamMembers } from './changelog';
import { authorize, requireCareerOfficeId, requireCompanyId, type ServiceContext } from './context';
import { getPublicInternship, listPublicInternshipsByIds } from './internships';
import { oid, pageArgs, parseInput, toPage } from './util';

// ---------------------------------------------------------------------------
// Saved internships (students only, always scoped to the caller)
// ---------------------------------------------------------------------------

export async function saveInternship(ctx: ServiceContext, internshipId: string): Promise<void> {
  const actor = authorize(ctx, 'internship:save');
  const id = parseInput(objectIdSchema, internshipId);
  await getPublicInternship(id, ctx.now); // only approved postings of active companies can be saved
  await SavedInternship.updateOne(
    { studentId: oid(actor.id), internshipId: oid(id) },
    { $setOnInsert: { savedAt: ctx.now } },
    { upsert: true },
  );
}

export async function unsaveInternship(ctx: ServiceContext, internshipId: string): Promise<void> {
  const actor = authorize(ctx, 'internship:save');
  const id = parseInput(objectIdSchema, internshipId);
  await SavedInternship.deleteOne({ studentId: oid(actor.id), internshipId: oid(id) });
}

export async function listSavedInternships(ctx: ServiceContext, opts: { page?: number } = {}): Promise<Page<InternshipView>> {
  const actor = authorize(ctx, 'internship:save');
  const { page, pageSize, skip } = pageArgs(opts.page, 24);
  const filter = { studentId: oid(actor.id) };
  const [rows, total] = await Promise.all([
    SavedInternship.find(filter, { internshipId: 1 }).sort({ savedAt: -1 }).skip(skip).limit(pageSize).lean(),
    SavedInternship.countDocuments(filter),
  ]);
  const items = await listPublicInternshipsByIds(rows.map((r) => r.internshipId.toString()), ctx.now);
  return toPage(items, total, page, pageSize);
}

/** What a posting's page needs to know about the viewer. Never throws for anonymous viewers. */
export async function getInternshipViewerState(ctx: ServiceContext, internshipId: string): Promise<InternshipViewerState> {
  const actor = ctx.actor;
  const r = objectIdSchema.safeParse(internshipId);
  if (!actor || actor.role !== 'STUDENT' || actor.status !== 'ACTIVE' || !r.success) return { application: null, saved: false };
  const [app, saved] = await Promise.all([
    Application.findOne({ studentId: oid(actor.id), internshipId: oid(r.data) }, { status: 1 }).lean(),
    SavedInternship.exists({ studentId: oid(actor.id), internshipId: oid(r.data) }),
  ]);
  return {
    application: app ? { id: app._id.toString(), status: app.status as ApplicationStatus } : null,
    saved: Boolean(saved),
  };
}

/** Viewer state for many postings at once (browse lists). Students only; others get an empty map. */
export async function getViewerStates(ctx: ServiceContext, internshipIds: string[]): Promise<Record<string, InternshipViewerState>> {
  const actor = ctx.actor;
  const ids = [...new Set(internshipIds)].filter((id) => objectIdSchema.safeParse(id).success).slice(0, 100);
  if (!actor || actor.role !== 'STUDENT' || actor.status !== 'ACTIVE' || ids.length === 0) return {};
  const studentId = oid(actor.id);
  const [apps, saved] = await Promise.all([
    Application.find({ studentId, internshipId: { $in: ids.map(oid) } }, { status: 1, internshipId: 1 }).lean(),
    SavedInternship.find({ studentId, internshipId: { $in: ids.map(oid) } }, { internshipId: 1 }).lean(),
  ]);
  const out: Record<string, InternshipViewerState> = {};
  for (const id of ids) out[id] = { application: null, saved: false };
  for (const a of apps) out[a.internshipId.toString()]!.application = { id: a._id.toString(), status: a.status as ApplicationStatus };
  for (const s of saved) out[s.internshipId.toString()]!.saved = true;
  return out;
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

/** Public numbers for the landing page. Counts only, computed live. */
export async function getPublicStats(now: Date = new Date()): Promise<PublicStats> {
  const activeIds = (await Company.find({ status: 'ACTIVE' }, { _id: 1 }).lean()).map((c) => c._id);
  const [openInternships, careerOffices, applications] = await Promise.all([
    Internship.countDocuments({ status: 'APPROVED', isOpen: true, deadlineAt: { $gte: now }, companyId: { $in: activeIds } }),
    CareerOffice.countDocuments({ status: 'ACTIVE' }),
    Application.estimatedDocumentCount(),
  ]);
  return { openInternships, companies: activeIds.length, careerOffices, applications };
}

export async function getStudentStats(ctx: ServiceContext): Promise<StudentStats> {
  const actor = authorize(ctx, 'application:view-own');
  const studentId = oid(actor.id);
  const [rows, saved] = await Promise.all([
    Application.aggregate<{ _id: ApplicationStatus; n: number }>([{ $match: { studentId } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    SavedInternship.countDocuments({ studentId }),
  ]);
  const counts = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatus, number>;
  for (const r of rows) counts[r._id] = r.n;
  return { counts, saved };
}

/** Daily applications for a company over `days` days, in the platform timezone. */
export async function companyApplicationTrend(ctx: ServiceContext, days = 30): Promise<{ date: string; applications: number }[]> {
  const actor = authorize(ctx, 'application:view-company');
  const companyId = oid(requireCompanyId(actor));
  const since = new Date(ctx.now.getTime() - days * 86_400_000);
  const rows = await Application.aggregate<{ _id: string; n: number }>([
    { $match: { companyId, appliedAt: { $gte: since } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$appliedAt', timezone: ctx.timeZone } }, n: { $sum: 1 } } },
  ]);
  const byDay = new Map(rows.map((r) => [r._id, r.n]));
  const out: { date: string; applications: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = todayInZone(new Date(ctx.now.getTime() - i * 86_400_000), ctx.timeZone);
    out.push({ date, applications: byDay.get(date) ?? 0 });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Activity feed: what changed recently, scoped exactly like the rest of the role's data
// ---------------------------------------------------------------------------

type HistoryRow = { from: string | null; to: string; at: Date; note?: string | null };
type ReviewRow = { decision: string; reason?: string | null; at: Date };
const statusLabel = (s: string) => LABELS.applicationStatus[s as ApplicationStatus] ?? s;

export async function getActivity(ctx: ServiceContext, limit = 12): Promise<ActivityItem[]> {
  const actor = authorize(ctx, 'activity:view');
  const items: ActivityItem[] = [];

  if (actor.role === 'STUDENT') {
    const apps = await Application.find({ studentId: oid(actor.id) }, { statusHistory: 1, internshipId: 1 })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .populate({ path: 'internshipId', select: 'title' })
      .lean();
    for (const a of apps) {
      const title = (a.internshipId as unknown as { title?: string } | null)?.title ?? 'an internship';
      for (const [i, h] of (a.statusHistory as HistoryRow[]).entries()) {
        items.push({
          id: `${a._id}-${i}`,
          kind: h.from ? 'status' : 'application',
          title: h.from ? `${title}: ${statusLabel(h.to)}` : `You applied to ${title}`,
          detail: h.note ?? null,
          at: h.at.toISOString(),
          href: `/student/applications/${a._id}`,
        });
      }
    }
  } else if (actor.role === 'RECRUITER') {
    const companyId = oid(requireCompanyId(actor));
    const [apps, postings] = await Promise.all([
      Application.find({ companyId }, { appliedAt: 1, internshipId: 1, studentId: 1 })
        .sort({ appliedAt: -1 })
        .limit(limit)
        .populate([
          { path: 'internshipId', select: 'title' },
          { path: 'studentId', select: 'name' },
        ])
        .lean(),
      Internship.find({ companyId }, { title: 1, reviewHistory: 1 }).sort({ updatedAt: -1 }).limit(limit).lean(),
    ]);
    for (const a of apps) {
      const title = (a.internshipId as unknown as { title?: string } | null)?.title ?? 'a posting';
      const name = (a.studentId as unknown as { name?: string } | null)?.name ?? 'A student';
      items.push({ id: `app-${a._id}`, kind: 'application', title: `${name} applied to ${title}`, detail: null, at: a.appliedAt.toISOString(), href: `/recruiter/applicants/${a._id}` });
    }
    for (const p of postings) {
      for (const [i, h] of (p.reviewHistory as ReviewRow[]).entries()) {
        if (h.decision !== 'APPROVED' && h.decision !== 'REJECTED') continue;
        items.push({
          id: `rev-${p._id}-${i}`,
          kind: 'review',
          title: `${p.title} was ${h.decision === 'APPROVED' ? 'approved' : 'rejected'}`,
          detail: h.reason ?? null,
          at: h.at.toISOString(),
          href: `/recruiter/internships/${p._id}`,
        });
      }
    }
  } else if (actor.role === 'CAREER_OFFICE') {
    const careerOfficeId = oid(requireCareerOfficeId(actor));
    const postings = await Internship.find({ careerOfficeId }, { title: 1, status: 1, reviewHistory: 1, companyId: 1 })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .populate({ path: 'companyId', select: 'name' })
      .lean();
    for (const p of postings) {
      const company = (p.companyId as unknown as { name?: string } | null)?.name ?? 'A company';
      for (const [i, h] of (p.reviewHistory as ReviewRow[]).entries()) {
        const submitted = h.decision === 'SUBMITTED' || h.decision === 'RESUBMITTED';
        items.push({
          id: `rev-${p._id}-${i}`,
          kind: submitted ? 'submission' : 'review',
          title: submitted
            ? `${company} ${h.decision === 'RESUBMITTED' ? 'resubmitted' : 'submitted'} ${p.title}`
            : `${p.title} ${h.decision === 'APPROVED' ? 'approved' : 'rejected'}`,
          detail: h.reason ?? null,
          at: h.at.toISOString(),
          href: p.status === 'PENDING' ? `/career-office/review/${p._id}` : null,
        });
      }
    }
  } else {
    const logs = await AuditLog.find({ action: { $ne: 'USER_SIGNED_IN' } }).sort({ at: -1 }).limit(limit).lean();
    for (const l of logs) {
      items.push({ id: l._id.toString(), kind: 'audit', title: l.summary, detail: l.actorEmail ?? null, at: l.at.toISOString(), href: '/owner/audit' });
    }
  }

  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

// ---------------------------------------------------------------------------
// Development Journey (public)
// ---------------------------------------------------------------------------

const DONE = new Set(['completed', 'verified']);

/** Every number on the journey site is derived from published entries. Nothing is hard-coded. */
export function computeJourneyStats(entries: ChangelogEntryView[], teamSize: number): JourneyStats {
  const done = entries.filter((e) => DONE.has(e.workStatus));
  const storyIds = new Set(done.flatMap((e) => e.storyIds).filter((id) => STORIES.some((s) => s.id === id)));
  const dates = entries.map((e) => e.date).sort();
  const first = dates[0];
  const last = dates.at(-1);
  const days = first && last ? Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1 : 0;
  return {
    teamSize,
    milestones: done.length,
    totalMilestones: entries.length,
    storiesCompleted: storyIds.size,
    totalStories: STORIES.length,
    storyPointsCompleted: STORIES.filter((s) => storyIds.has(s.id)).reduce((a, s) => a + s.points, 0),
    releases: done.filter((e) => e.category === 'release').length,
    screenshots: entries.reduce((a, e) => a + e.images.length, 0),
    firstDate: first ?? null,
    lastDate: last ?? null,
    days,
    sprints: [...new Set(entries.map((e) => e.sprint))].sort((a, b) => a - b),
    verified: entries.filter((e) => e.workStatus === 'verified').length,
  };
}

export async function getJourneyData(): Promise<JourneyData> {
  const [entries, team] = await Promise.all([listPublishedEntries(), listTeamMembers()]);
  return { entries, team, stats: computeJourneyStats(entries, team.length) };
}

export async function getPublishedEntryOrThrow(slug: string): Promise<ChangelogEntryView> {
  const entry = await getPublishedEntry(slug);
  if (!entry) throw notFound('Chapter not found.');
  return entry;
}
