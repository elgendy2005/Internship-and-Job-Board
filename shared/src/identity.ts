import { GOOGLE_ISSUERS, type Role, type RoleSource } from './constants';

/**
 * IJB-5 - Pure identity rules for Google sign-in. No I/O happens here, so every branch
 * is unit-tested.
 *
 * Auth.js has already verified the ID token signature, `iss`, `aud`, `exp` and the
 * `nonce`/PKCE/state checks by the time these functions run. We re-check the claims we depend
 * on (defence in depth) and never trust anything that the browser sends.
 */

export interface GoogleClaims {
  iss?: unknown;
  aud?: unknown;
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  picture?: unknown;
  hd?: unknown;
  exp?: unknown;
}

export interface VerifiedIdentity {
  provider: 'google';
  /** Google's stable, never-reassigned account id (the `sub` claim). The identity key. */
  providerAccountId: string;
  email: string;
  /** True only when Google asserts `email_verified: true`. */
  emailVerified: boolean;
  name: string;
  image: string | null;
  /** Google Workspace hosted domain, if any (informational only). */
  hostedDomain: string | null;
}

export type IdentityResult =
  | { ok: true; identity: VerifiedIdentity }
  | { ok: false; reason: IdentityFailure };

export type IdentityFailure =
  | 'INVALID_ISSUER'
  | 'INVALID_AUDIENCE'
  | 'MISSING_SUBJECT'
  | 'MISSING_EMAIL'
  | 'TOKEN_EXPIRED';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailDomain(email: string): string {
  const at = email.lastIndexOf('@');
  return at === -1 ? '' : email.slice(at + 1).toLowerCase();
}

function audienceMatches(aud: unknown, clientId: string): boolean {
  if (typeof aud === 'string') return aud === clientId;
  if (Array.isArray(aud)) return aud.includes(clientId);
  return false;
}

export function validateGoogleClaims(
  claims: GoogleClaims,
  opts: { clientId: string; now?: Date },
): IdentityResult {
  if (typeof claims.iss !== 'string' || !(GOOGLE_ISSUERS as readonly string[]).includes(claims.iss)) {
    return { ok: false, reason: 'INVALID_ISSUER' };
  }
  if (!audienceMatches(claims.aud, opts.clientId)) return { ok: false, reason: 'INVALID_AUDIENCE' };
  if (typeof claims.exp === 'number') {
    const now = (opts.now ?? new Date()).getTime() / 1000;
    if (claims.exp < now) return { ok: false, reason: 'TOKEN_EXPIRED' };
  }
  if (typeof claims.sub !== 'string' || claims.sub.length === 0 || claims.sub.length > 255) {
    return { ok: false, reason: 'MISSING_SUBJECT' };
  }
  if (typeof claims.email !== 'string' || !EMAIL_RE.test(claims.email.trim())) {
    return { ok: false, reason: 'MISSING_EMAIL' };
  }
  const email = normalizeEmail(claims.email);
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
  const name =
    typeof claims.name === 'string' && claims.name.trim() ? claims.name.trim().slice(0, 120) : email.split('@')[0]!;
  const image = typeof claims.picture === 'string' && claims.picture.startsWith('https://') ? claims.picture : null;
  const hostedDomain = typeof claims.hd === 'string' ? claims.hd.toLowerCase() : null;

  return {
    ok: true,
    identity: {
      provider: 'google',
      providerAccountId: claims.sub,
      email,
      emailVerified,
      name,
      image,
      hostedDomain,
    },
  };
}

/** The university badge applies only to verified emails on an approved domain. It grants nothing. */
export function universityForEmail(
  email: string,
  emailVerified: boolean,
  universityDomains: readonly { domain: string; name: string }[],
): string | null {
  if (!emailVerified) return null;
  const domain = emailDomain(email);
  const match = universityDomains.find((u) => domain === u.domain || domain.endsWith(`.${u.domain}`));
  return match ? match.name : null;
}

export interface RoleInputs {
  email: string;
  emailVerified: boolean;
  initialOwnerEmail: string | null;
  existing: {
    role: Role;
    roleSource: RoleSource;
    companyId: string | null;
    careerOfficeId: string | null;
  } | null;
  /** Active company whose authorizedEmails contains this email (looked up server-side). */
  companyMatch: string | null;
  /** Active career office whose adminEmails contains this email (looked up server-side). */
  careerOfficeMatch: string | null;
}

export interface RoleDecision {
  role: Role;
  roleSource: RoleSource;
  companyId: string | null;
  careerOfficeId: string | null;
  /** Set when a privileged grant was skipped because the email is not verified. */
  notice: 'UNVERIFIED_EMAIL_PRIVILEGE_SKIPPED' | null;
}

/**
 * Trusted, server-side role resolution performed at every sign-in.
 *
 * 1. An existing OWNER is never downgraded by sign-in.
 * 2. A verified email equal to INITIAL_OWNER_EMAIL becomes OWNER (bootstrap, idempotent).
 * 3. A role the Owner granted explicitly (ADMIN_GRANT) is kept.
 * 4. A verified email on an active company's allowlist becomes RECRUITER for that company.
 * 5. A verified email on an active career office's allowlist becomes CAREER_OFFICE.
 * 6. Otherwise the user is a STUDENT. This also revokes a role whose email authorization was removed.
 *
 * Unverified emails can never obtain a privileged role through email matching.
 */
export function resolveRole(input: RoleInputs): RoleDecision {
  const { existing } = input;
  const email = normalizeEmail(input.email);

  if (existing?.role === 'OWNER') {
    return { role: 'OWNER', roleSource: existing.roleSource, companyId: null, careerOfficeId: null, notice: null };
  }

  const wouldBePrivileged =
    (input.initialOwnerEmail !== null && normalizeEmail(input.initialOwnerEmail) === email) ||
    input.companyMatch !== null ||
    input.careerOfficeMatch !== null;

  if (input.emailVerified && input.initialOwnerEmail && normalizeEmail(input.initialOwnerEmail) === email) {
    return { role: 'OWNER', roleSource: 'BOOTSTRAP', companyId: null, careerOfficeId: null, notice: null };
  }

  if (existing?.roleSource === 'ADMIN_GRANT') {
    return {
      role: existing.role,
      roleSource: 'ADMIN_GRANT',
      companyId: existing.companyId,
      careerOfficeId: existing.careerOfficeId,
      notice: null,
    };
  }

  if (input.emailVerified && input.companyMatch) {
    return {
      role: 'RECRUITER',
      roleSource: 'EMAIL_AUTHORIZATION',
      companyId: input.companyMatch,
      careerOfficeId: null,
      notice: null,
    };
  }

  if (input.emailVerified && input.careerOfficeMatch) {
    return {
      role: 'CAREER_OFFICE',
      roleSource: 'EMAIL_AUTHORIZATION',
      companyId: null,
      careerOfficeId: input.careerOfficeMatch,
      notice: null,
    };
  }

  return {
    role: 'STUDENT',
    roleSource: 'DEFAULT',
    companyId: null,
    careerOfficeId: null,
    notice: !input.emailVerified && wouldBePrivileged ? 'UNVERIFIED_EMAIL_PRIVILEGE_SKIPPED' : null,
  };
}
