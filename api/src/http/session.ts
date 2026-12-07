import { createHash } from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import { EncryptJWT, SignJWT, jwtDecrypt, jwtVerify } from 'jose';
import { env } from '../config/env';

/**
 * Session = an httpOnly cookie holding a signed JWT with ONLY { uid, sv }
 * (user id + session version). The user is reloaded from MongoDB on every request,
 * so a suspension or role change applies immediately, and bumping `sessionVersion`
 * invalidates every outstanding cookie for that user.
 */
export const SESSION_COOKIE = 'ijb_session';
export const OAUTH_COOKIE = 'ijb_oauth';
export const SESSION_MAX_AGE_S = 7 * 24 * 60 * 60;
/** Re-issue the cookie when it is older than this, so active users stay signed in. */
export const SESSION_REFRESH_AFTER_S = 24 * 60 * 60;
const OAUTH_MAX_AGE_S = 10 * 60;
const ISSUER = 'ijb-api';

const keyFor = (purpose: string) => createHash('sha256').update(`${purpose}:${env().AUTH_SECRET}`).digest();

export function cookieOptions(maxAgeSeconds: number): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env().isProduction,
    path: '/',
    maxAge: maxAgeSeconds * 1000,
  };
}

export interface SessionClaims {
  uid: string;
  sv: number;
  iat: number;
}

export async function signSession(uid: string, sv: number): Promise<string> {
  return new SignJWT({ uid, sv })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience('session')
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_S}s`)
    .sign(keyFor('session'));
}

export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token || token.length > 2048) return null;
  try {
    const { payload } = await jwtVerify(token, keyFor('session'), { issuer: ISSUER, audience: 'session', algorithms: ['HS256'] });
    if (typeof payload.uid !== 'string' || typeof payload.sv !== 'number' || typeof payload.iat !== 'number') return null;
    return { uid: payload.uid, sv: payload.sv, iat: payload.iat };
  } catch {
    return null;
  }
}

export async function setSessionCookie(res: Response, uid: string, sv: number): Promise<void> {
  res.cookie(SESSION_COOKIE, await signSession(uid, sv), cookieOptions(SESSION_MAX_AGE_S));
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions(0), maxAge: undefined });
}

/** Short-lived, encrypted OAuth transaction (PKCE verifier, state, nonce, where to return). */
export interface OAuthTransaction {
  verifier: string;
  state: string;
  nonce: string;
  callbackPath: string;
}

export async function sealOAuthTransaction(tx: OAuthTransaction): Promise<string> {
  return new EncryptJWT({ ...tx })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuer(ISSUER)
    .setAudience('oauth')
    .setIssuedAt()
    .setExpirationTime(`${OAUTH_MAX_AGE_S}s`)
    .encrypt(keyFor('oauth'));
}

export async function openOAuthTransaction(token: string | undefined): Promise<OAuthTransaction | null> {
  if (!token || token.length > 4096) return null;
  try {
    const { payload } = await jwtDecrypt(token, keyFor('oauth'), { issuer: ISSUER, audience: 'oauth' });
    const { verifier, state, nonce, callbackPath } = payload as Record<string, unknown>;
    if ([verifier, state, nonce, callbackPath].some((v) => typeof v !== 'string')) return null;
    return { verifier, state, nonce, callbackPath } as OAuthTransaction;
  } catch {
    return null;
  }
}

export const oauthCookieOptions = () => cookieOptions(OAUTH_MAX_AGE_S);

/**
 * Only same-origin, absolute paths may be used as a post-sign-in destination.
 * Rejects protocol-relative (//evil), backslash tricks (/\evil), schemes and control characters.
 */
export function safeCallbackPath(raw: unknown, fallback = '/dashboard'): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512) return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return fallback;
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return fallback;
  try {
    const u = new URL(raw, 'http://placeholder.invalid');
    if (u.origin !== 'http://placeholder.invalid') return fallback;
    if (u.pathname.startsWith('/api/')) return fallback;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return fallback;
  }
}
