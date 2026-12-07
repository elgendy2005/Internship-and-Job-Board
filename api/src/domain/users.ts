import {
  AUDIT_ACTIONS,
  conflict,
  escapeRegExp,
  forbidden,
  notFound,
  objectIdSchema,
  safeUrlSchema,
  userAdminUpdateSchema,
  userStatusSchema,
  type AuditAction,
  type Role,
  type RoleSource,
  type UserStatus,
} from '@ijb/shared';
import { Account, Application, AuditLog, CareerOffice, Company, User } from '@ijb/api/database';
import { z } from 'zod';
import { recordAudit } from './audit';
import { authorize, requireSignedIn, type ServiceContext } from './context';
import { iso, oid, pageArgs, parseInput, toPage, type Page } from './util';

export interface UserView {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  role: Role;
  roleSource: RoleSource;
  status: UserStatus;
  university: string | null;
  company: { id: string; name: string } | null;
  careerOffice: { id: string; name: string } | null;
  createdAt: string | null;
  lastLoginAt: string | null;
}

type Lean = {
  _id: unknown;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  role: string;
  roleSource: string;
  status: string;
  university?: string | null;
  companyId?: { _id: unknown; name: string } | null;
  careerOfficeId?: { _id: unknown; name: string } | null;
  createdAt?: Date;
  lastLoginAt?: Date | null;
};

function view(u: Lean): UserView {
  return {
    id: String(u._id),
    name: u.name,
    email: u.email,
    emailVerified: u.emailVerified,
    image: u.image ?? null,
    role: u.role as Role,
    roleSource: u.roleSource as RoleSource,
    status: u.status as UserStatus,
    university: u.university ?? null,
    company: u.companyId ? { id: String(u.companyId._id), name: u.companyId.name } : null,
    careerOffice: u.careerOfficeId ? { id: String(u.careerOfficeId._id), name: u.careerOfficeId.name } : null,
    createdAt: iso(u.createdAt),
    lastLoginAt: iso(u.lastLoginAt),
  };
}

const POPULATE = [
  { path: 'companyId', select: 'name' },
  { path: 'careerOfficeId', select: 'name' },
];

export async function listUsers(
  ctx: ServiceContext,
  opts: { q?: string; role?: Role; status?: UserStatus; page?: number } = {},
): Promise<Page<UserView>> {
  authorize(ctx, 'user:manage');
  const filter: Record<string, unknown> = {};
  if (opts.q) {
    const rx = { $regex: escapeRegExp(opts.q.slice(0, 80)), $options: 'i' };
    filter.$or = [{ name: rx }, { email: rx }];
  }
  if (opts.role) filter.role = opts.role;
  if (opts.status) filter.status = opts.status;
  const { page, pageSize, skip } = pageArgs(opts.page, 25);
  const [docs, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(pageSize).populate(POPULATE).lean(),
    User.countDocuments(filter),
  ]);
  return toPage((docs as unknown as Lean[]).map(view), total, page, pageSize);
}

export async function getUserDetail(ctx: ServiceContext, userId: string) {
  authorize(ctx, 'user:manage');
  const id = parseInput(objectIdSchema, userId);
  const u = await User.findById(id).populate(POPULATE).lean();
  if (!u) throw notFound('User not found.');
  const [accounts, applicationCount, activity] = await Promise.all([
    Account.find({ userId: id }, { provider: 1, createdAt: 1, hostedDomain: 1 }).lean(),
    Application.countDocuments({ studentId: id }),
    AuditLog.find({ $or: [{ actorId: oid(id) }, { targetType: 'User', targetId: id }] }).sort({ at: -1 }).limit(25).lean(),
  ]);
  return {
    user: view(u as unknown as Lean),
    accounts: accounts.map((a) => ({ provider: a.provider, linkedAt: iso((a as { createdAt?: Date }).createdAt), hostedDomain: a.hostedDomain ?? null })),
    applicationCount,
    activity: activity.map((a) => ({ id: a._id.toString(), action: a.action as AuditAction, summary: a.summary, at: a.at.toISOString(), actorEmail: a.actorEmail })),
  };
}

/** Owner assigns a role to a specific user record. The grant is pinned (ADMIN_GRANT) so sign-in will not override it. */
export async function changeUserRole(ctx: ServiceContext, input: unknown): Promise<UserView> {
  const actor = authorize(ctx, 'user:manage');
  const data = parseInput(userAdminUpdateSchema, input);
  if (data.userId === actor.id) throw forbidden('You cannot change your own role.');
  const user = await User.findById(data.userId);
  if (!user) throw notFound('User not found.');

  if (user.role === 'OWNER' && data.role !== 'OWNER') {
    const owners = await User.countDocuments({ role: 'OWNER', status: 'ACTIVE' });
    if (owners <= 1) throw conflict('The platform must keep at least one active Owner.');
  }
  let companyId: string | null = null;
  let careerOfficeId: string | null = null;
  if (data.role === 'RECRUITER') {
    if (!(await Company.exists({ _id: data.companyId, status: 'ACTIVE' }))) throw notFound('Choose an active company.');
    companyId = data.companyId;
  }
  if (data.role === 'CAREER_OFFICE') {
    if (!(await CareerOffice.exists({ _id: data.careerOfficeId, status: 'ACTIVE' }))) throw notFound('Choose an active career office.');
    careerOfficeId = data.careerOfficeId;
  }
  const before = { role: user.role, companyId: user.companyId?.toString() ?? null, careerOfficeId: user.careerOfficeId?.toString() ?? null };
  user.set({ role: data.role, roleSource: 'ADMIN_GRANT', companyId, careerOfficeId });
  user.sessionVersion += 1; // force re-authentication with the new role
  await user.save();
  await recordAudit(actor, {
    action: 'USER_ROLE_CHANGED',
    targetType: 'User',
    targetId: data.userId,
    summary: `${user.email}: ${before.role} -> ${data.role}`,
    metadata: { before, after: { role: data.role, companyId, careerOfficeId } },
  });
  const fresh = await User.findById(data.userId).populate(POPULATE).lean();
  return view(fresh as unknown as Lean);
}

export async function setUserStatus(ctx: ServiceContext, input: unknown): Promise<UserView> {
  const actor = authorize(ctx, 'user:manage');
  const data = parseInput(userStatusSchema, input);
  if (data.userId === actor.id) throw forbidden('You cannot suspend your own account.');
  const user = await User.findById(data.userId);
  if (!user) throw notFound('User not found.');
  if (user.role === 'OWNER' && data.status === 'SUSPENDED') throw forbidden('Owners cannot be suspended. Change the role first.');
  user.set({ status: data.status, suspendedReason: data.status === 'SUSPENDED' ? data.reason ?? null : null });
  user.sessionVersion += 1; // ends every active session immediately
  await user.save();
  await recordAudit(actor, {
    action: data.status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
    targetType: 'User',
    targetId: data.userId,
    summary: `${user.email} ${data.status === 'SUSPENDED' ? 'suspended' : 'reactivated'}`,
    metadata: data.reason ? { reason: data.reason } : {},
  });
  const fresh = await User.findById(data.userId).populate(POPULATE).lean();
  return view(fresh as unknown as Lean);
}

// ---------------------------------------------------------------------------
// Own profile: only harmless fields. Role, email and status are never editable here.
// ---------------------------------------------------------------------------

export const profileSchema = z
  .object({
    name: z.string().trim().min(2, { error: 'Name must be at least 2 characters.' }).max(120),
    headline: z.string().trim().max(160).optional().transform((v) => v || null),
    defaultCvUrl: z.union([z.literal(''), safeUrlSchema]).optional().transform((v) => v || null),
  })
  .strict(); // unknown keys such as "role" are rejected outright

export async function getOwnProfile(ctx: ServiceContext) {
  const actor = requireSignedIn(ctx);
  const u = await User.findById(actor.id).populate(POPULATE).lean();
  if (!u) throw notFound('User not found.');
  return { ...view(u as unknown as Lean), headline: u.headline ?? null, defaultCvUrl: u.defaultCvUrl ?? null };
}

export async function updateOwnProfile(ctx: ServiceContext, input: unknown) {
  const actor = requireSignedIn(ctx);
  const data = parseInput(profileSchema, input);
  await User.updateOne({ _id: actor.id }, { $set: data });
  return getOwnProfile(ctx);
}

// ---------------------------------------------------------------------------
// Audit logs and analytics (Owner)
// ---------------------------------------------------------------------------

export async function listAuditLogs(
  ctx: ServiceContext,
  opts: { action?: string; q?: string; page?: number } = {},
) {
  authorize(ctx, 'audit:view');
  const filter: Record<string, unknown> = {};
  if (opts.action && (AUDIT_ACTIONS as readonly string[]).includes(opts.action)) filter.action = opts.action;
  if (opts.q) {
    const rx = { $regex: escapeRegExp(opts.q.slice(0, 80)), $options: 'i' };
    filter.$or = [{ actorEmail: rx }, { summary: rx }];
  }
  const { page, pageSize, skip } = pageArgs(opts.page, 50);
  const [docs, total] = await Promise.all([
    AuditLog.find(filter).sort({ at: -1 }).skip(skip).limit(pageSize).lean(),
    AuditLog.countDocuments(filter),
  ]);
  return toPage(
    docs.map((d) => ({
      id: d._id.toString(),
      action: d.action as AuditAction,
      actorEmail: d.actorEmail ?? 'system',
      actorRole: d.actorRole ?? null,
      targetType: d.targetType,
      targetId: d.targetId ?? null,
      summary: d.summary,
      metadata: (d.metadata ?? {}) as Record<string, unknown>,
      at: d.at.toISOString(),
    })),
    total,
    page,
    pageSize,
  );
}
