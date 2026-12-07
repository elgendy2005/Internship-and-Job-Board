import {
  normalizeEmail,
  resolveRole,
  universityForEmail,
  type Role,
  type RoleSource,
  type VerifiedIdentity,
} from '@ijb/shared';
import { Account, CareerOffice, Company, isDuplicateKeyError, User, type UserDoc } from '@ijb/api/database';
import { recordAudit } from './audit';
import type { Actor } from './context';
import { getSettings } from './settings';

export type SignInIdentity = Omit<VerifiedIdentity, 'provider'> & { provider: 'google' | 'test-login' };

export type SignInFailure = 'ACCOUNT_EXISTS' | 'SUSPENDED' | 'NOT_ALLOWED';

export type SignInOutcome =
  | {
      ok: true;
      userId: string;
      sessionVersion: number;
      role: Role;
      isNewUser: boolean;
      notice: 'UNVERIFIED_EMAIL_PRIVILEGE_SKIPPED' | null;
    }
  | { ok: false; code: SignInFailure };

function actorOf(user: Pick<UserDoc, '_id' | 'email' | 'name' | 'role' | 'status' | 'companyId' | 'careerOfficeId'>): Actor {
  return {
    id: user._id.toHexString(),
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    companyId: user.companyId ? user.companyId.toString() : null,
    careerOfficeId: user.careerOfficeId ? user.careerOfficeId.toString() : null,
  };
}

/**
 * IJB-5 - Resolve a verified external identity to a platform user.
 *
 * Security properties:
 *  - Identities are keyed by (provider, providerAccountId); accounts are NEVER linked by email.
 *    If the email already belongs to a different identity, sign-in is refused (ACCOUNT_EXISTS).
 *  - Roles come only from trusted server-side data (INITIAL_OWNER_EMAIL, company and office
 *    allowlists, Owner grants), and email-based grants require a verified email.
 *  - Suspended users cannot sign in.
 */
export async function signInWithIdentity(
  identity: SignInIdentity,
  opts: { initialOwnerEmail?: string | null; now?: Date } = {},
): Promise<SignInOutcome> {
  const now = opts.now ?? new Date();
  const initialOwnerEmail = opts.initialOwnerEmail ? normalizeEmail(opts.initialOwnerEmail) : null;
  const claimedEmail = normalizeEmail(identity.email);

  const account = await Account.findOne({
    provider: identity.provider,
    providerAccountId: identity.providerAccountId,
  });

  let user = account ? await User.findById(account.userId) : null;
  const isNewUser = !user;

  if (!user) {
    // No identity link yet. If someone already owns this email, refuse: no automatic linking.
    if (await User.exists({ email: claimedEmail })) return { ok: false, code: 'ACCOUNT_EXISTS' };
  }

  if (user?.status === 'SUSPENDED') return { ok: false, code: 'SUSPENDED' };

  // The email and verification state we trust for this sign-in.
  let email = claimedEmail;
  let emailVerified = identity.emailVerified;
  if (user && user.email !== claimedEmail) {
    // The Google account's email changed. Adopt it only if no other user owns it.
    const taken = await User.exists({ email: claimedEmail, _id: { $ne: user._id } });
    if (taken) {
      email = user.email;
      emailVerified = false; // the stored address is not asserted by this token
    }
  }

  const [company, office, settings] = await Promise.all([
    emailVerified ? Company.findOne({ status: 'ACTIVE', 'authorizedEmails.email': email }, { _id: 1 }).lean() : null,
    emailVerified ? CareerOffice.findOne({ status: 'ACTIVE', 'adminEmails.email': email }, { _id: 1 }).lean() : null,
    getSettings(),
  ]);

  const decision = resolveRole({
    email,
    emailVerified,
    initialOwnerEmail,
    existing: user
      ? {
          role: user.role,
          roleSource: user.roleSource as RoleSource,
          companyId: user.companyId?.toString() ?? null,
          careerOfficeId: user.careerOfficeId?.toString() ?? null,
        }
      : null,
    companyMatch: company?._id.toString() ?? null,
    careerOfficeMatch: office?._id.toString() ?? null,
  });

  const university = universityForEmail(email, emailVerified, settings.universityDomains);

  // Student access policy (configurable by the Owner). Privileged roles are unaffected.
  if (decision.role === 'STUDENT') {
    if (settings.studentAccessPolicy === 'VERIFIED_EMAIL' && !emailVerified) return { ok: false, code: 'NOT_ALLOWED' };
    if (settings.studentAccessPolicy === 'UNIVERSITY_EMAIL' && !university) return { ok: false, code: 'NOT_ALLOWED' };
  }

  const before = user
    ? { role: user.role, companyId: user.companyId?.toString() ?? null, careerOfficeId: user.careerOfficeId?.toString() ?? null }
    : null;

  try {
    if (!user) {
      user = await User.create({
        email,
        emailVerified,
        name: identity.name || email.split('@')[0]!,
        image: identity.image,
        role: decision.role,
        roleSource: decision.roleSource,
        companyId: decision.companyId,
        careerOfficeId: decision.careerOfficeId,
        university,
        lastLoginAt: now,
      });
      await Account.create({
        userId: user._id,
        provider: identity.provider,
        providerAccountId: identity.providerAccountId,
        emailAtLink: claimedEmail,
        hostedDomain: identity.hostedDomain,
      });
    } else {
      const roleChanged =
        before!.role !== decision.role ||
        before!.companyId !== decision.companyId ||
        before!.careerOfficeId !== decision.careerOfficeId;
      user.set({
        email,
        emailVerified,
        name: identity.name || user.name,
        image: identity.image ?? user.image,
        role: decision.role,
        roleSource: decision.roleSource,
        companyId: decision.companyId,
        careerOfficeId: decision.careerOfficeId,
        university,
        lastLoginAt: now,
      });
      if (roleChanged) user.sessionVersion += 1;
      await user.save();
    }
  } catch (err) {
    // A concurrent sign-in created the same user or account. Do not link: refuse safely.
    if (isDuplicateKeyError(err)) return { ok: false, code: 'ACCOUNT_EXISTS' };
    throw err;
  }

  const actor = actorOf(user);
  if (decision.roleSource === 'BOOTSTRAP' && before?.role !== 'OWNER') {
    await recordAudit(actor, {
      action: 'OWNER_BOOTSTRAPPED',
      targetType: 'User',
      targetId: actor.id,
      summary: `Initial owner ${email} provisioned from INITIAL_OWNER_EMAIL`,
    });
  } else if (before && (before.role !== decision.role || before.companyId !== decision.companyId || before.careerOfficeId !== decision.careerOfficeId)) {
    await recordAudit(actor, {
      action: 'USER_ROLE_CHANGED',
      targetType: 'User',
      targetId: actor.id,
      summary: `Role resolved at sign-in: ${before.role} -> ${decision.role}`,
      metadata: { before, after: { role: decision.role, companyId: decision.companyId, careerOfficeId: decision.careerOfficeId }, source: decision.roleSource },
    });
  }
  await recordAudit(actor, {
    action: 'USER_SIGNED_IN',
    targetType: 'User',
    targetId: actor.id,
    summary: `${email} signed in${isNewUser ? ' for the first time' : ''}`,
    metadata: { provider: identity.provider, emailVerified, isNewUser },
  });

  return {
    ok: true,
    userId: actor.id,
    sessionVersion: user.sessionVersion,
    role: user.role,
    isNewUser,
    notice: decision.notice,
  };
}

/**
 * Load the current user for a session token. Runs on EVERY authenticated request, so a
 * suspension, role change or revoked authorization takes effect immediately.
 */
export async function loadSessionActor(userId: unknown, sessionVersion: unknown): Promise<Actor | null> {
  if (typeof userId !== 'string' || !/^[a-f0-9]{24}$/i.test(userId)) return null;
  const user = await User.findById(userId, {
    email: 1,
    name: 1,
    role: 1,
    status: 1,
    companyId: 1,
    careerOfficeId: 1,
    sessionVersion: 1,
  }).lean();
  if (!user) return null;
  if (typeof sessionVersion !== 'number' || sessionVersion !== user.sessionVersion) return null;
  if (user.status !== 'ACTIVE') return null;
  return actorOf(user as UserDoc);
}

/** Operator bootstrap (api/scripts/bootstrap-owner.ts). Idempotent; never downgrades anyone. */
export async function bootstrapOwnerByEmail(rawEmail: string): Promise<'PROMOTED' | 'ALREADY_OWNER' | 'NOT_FOUND'> {
  const email = normalizeEmail(rawEmail);
  const user = await User.findOne({ email });
  if (!user) return 'NOT_FOUND';
  if (user.role === 'OWNER') return 'ALREADY_OWNER';
  const before = user.role;
  user.set({ role: 'OWNER', roleSource: 'BOOTSTRAP', companyId: null, careerOfficeId: null, status: 'ACTIVE' });
  user.sessionVersion += 1;
  await user.save();
  await recordAudit(null, {
    action: 'OWNER_BOOTSTRAPPED',
    targetType: 'User',
    targetId: user._id.toHexString(),
    summary: `${email} promoted to Owner by the bootstrap script (was ${before})`,
  });
  return 'PROMOTED';
}
