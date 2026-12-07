import { describe, expect, it } from 'vitest';
import { resolveRole, universityForEmail, validateGoogleClaims, type RoleInputs } from '@ijb/shared';

const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
const NOW = new Date('2026-12-07T10:00:00Z');
const baseClaims = {
  iss: 'https://accounts.google.com',
  aud: CLIENT_ID,
  sub: '109876543210987654321',
  email: 'Student.One@Example.com',
  email_verified: true,
  name: 'Student One',
  picture: 'https://lh3.googleusercontent.com/a/photo',
  exp: NOW.getTime() / 1000 + 3600,
};

// IJB-5 - authentication: claim validation
describe('validateGoogleClaims (IJB-5)', () => {
  it('accepts a valid Google ID token and normalises the email', () => {
    const r = validateGoogleClaims(baseClaims, { clientId: CLIENT_ID, now: NOW });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.identity.providerAccountId).toBe(baseClaims.sub);
      expect(r.identity.email).toBe('student.one@example.com');
      expect(r.identity.emailVerified).toBe(true);
    }
  });

  it.each([
    [{ iss: 'https://evil.example.com' }, 'INVALID_ISSUER'],
    [{ iss: undefined }, 'INVALID_ISSUER'],
    [{ aud: 'another-client' }, 'INVALID_AUDIENCE'],
    [{ aud: undefined }, 'INVALID_AUDIENCE'],
    [{ exp: NOW.getTime() / 1000 - 10 }, 'TOKEN_EXPIRED'],
    [{ sub: '' }, 'MISSING_SUBJECT'],
    [{ sub: undefined }, 'MISSING_SUBJECT'],
    [{ email: undefined }, 'MISSING_EMAIL'],
    [{ email: 'not-an-email' }, 'MISSING_EMAIL'],
  ])('rejects invalid token claims %o -> %s', (patch, reason) => {
    const r = validateGoogleClaims({ ...baseClaims, ...patch }, { clientId: CLIENT_ID, now: NOW });
    expect(r).toEqual({ ok: false, reason });
  });

  it('treats a missing or false email_verified as unverified', () => {
    for (const v of [false, undefined, 'false', 1]) {
      const r = validateGoogleClaims({ ...baseClaims, email_verified: v }, { clientId: CLIENT_ID, now: NOW });
      expect(r.ok && r.identity.emailVerified).toBe(false);
    }
  });

  it('ignores non-https avatar URLs', () => {
    const r = validateGoogleClaims({ ...baseClaims, picture: 'javascript:alert(1)' }, { clientId: CLIENT_ID, now: NOW });
    expect(r.ok && r.identity.image).toBeNull();
  });
});

describe('university badge', () => {
  const domains = [{ domain: 'ecu.edu.eg', name: 'Egyptian Chinese University' }];
  it('applies to a verified ECU email', () =>
    expect(universityForEmail('a@ecu.edu.eg', true, domains)).toBe('Egyptian Chinese University'));
  it('applies to verified subdomains', () =>
    expect(universityForEmail('a@students.ecu.edu.eg', true, domains)).toBe('Egyptian Chinese University'));
  it('never applies to an unverified email', () => expect(universityForEmail('a@ecu.edu.eg', false, domains)).toBeNull());
  it('does not match look-alike domains', () => expect(universityForEmail('a@fakeecu.edu.eg', true, domains)).toBeNull());
});

// IJB-5 - trusted server-side role resolution and escalation prevention
describe('resolveRole', () => {
  const base: RoleInputs = {
    email: 'person@example.com',
    emailVerified: true,
    initialOwnerEmail: 'owner@example.com',
    existing: null,
    companyMatch: null,
    careerOfficeMatch: null,
  };

  it('defaults a new user to STUDENT', () => {
    expect(resolveRole(base)).toMatchObject({ role: 'STUDENT', roleSource: 'DEFAULT', notice: null });
  });

  it('bootstraps the initial owner only with a verified email', () => {
    expect(resolveRole({ ...base, email: 'OWNER@example.com' })).toMatchObject({ role: 'OWNER', roleSource: 'BOOTSTRAP' });
    expect(resolveRole({ ...base, email: 'owner@example.com', emailVerified: false })).toMatchObject({
      role: 'STUDENT',
      notice: 'UNVERIFIED_EMAIL_PRIVILEGE_SKIPPED',
    });
  });

  it('never downgrades an existing owner', () => {
    const r = resolveRole({
      ...base,
      initialOwnerEmail: null,
      existing: { role: 'OWNER', roleSource: 'BOOTSTRAP', companyId: null, careerOfficeId: null },
    });
    expect(r.role).toBe('OWNER');
  });

  it('grants RECRUITER from an active company allowlist with a verified email', () => {
    expect(resolveRole({ ...base, companyMatch: 'c1' })).toMatchObject({ role: 'RECRUITER', companyId: 'c1' });
  });

  it('grants CAREER_OFFICE from an office allowlist with a verified email', () => {
    expect(resolveRole({ ...base, careerOfficeMatch: 'o1' })).toMatchObject({ role: 'CAREER_OFFICE', careerOfficeId: 'o1' });
  });

  it('blocks privilege escalation through an unverified email on an allowlist', () => {
    expect(resolveRole({ ...base, emailVerified: false, companyMatch: 'c1' })).toMatchObject({
      role: 'STUDENT',
      companyId: null,
      notice: 'UNVERIFIED_EMAIL_PRIVILEGE_SKIPPED',
    });
    expect(resolveRole({ ...base, emailVerified: false, careerOfficeMatch: 'o1' }).role).toBe('STUDENT');
  });

  it('revokes an email-based recruiter role when the email was removed from the allowlist', () => {
    const r = resolveRole({
      ...base,
      existing: { role: 'RECRUITER', roleSource: 'EMAIL_AUTHORIZATION', companyId: 'c1', careerOfficeId: null },
    });
    expect(r).toMatchObject({ role: 'STUDENT', companyId: null });
  });

  it('keeps a role the Owner granted explicitly', () => {
    const r = resolveRole({
      ...base,
      existing: { role: 'CAREER_OFFICE', roleSource: 'ADMIN_GRANT', companyId: null, careerOfficeId: 'o9' },
    });
    expect(r).toMatchObject({ role: 'CAREER_OFFICE', careerOfficeId: 'o9', roleSource: 'ADMIN_GRANT' });
  });

  it('never grants a privileged role by email domain alone', () => {
    expect(resolveRole({ ...base, email: 'staff@ecu.edu.eg' }).role).toBe('STUDENT');
  });
});
