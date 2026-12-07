import { NextResponse, type NextRequest } from 'next/server';

/**
 * Coarse, fast gate: protected areas require a session cookie. This is NOT the security
 * boundary. Every protected layout re-validates the session against MongoDB and checks the
 * role (lib/session.ts), and every service authorizes again.
 */
const PROTECTED = ['/student', '/recruiter', '/career-office', '/owner', '/dashboard'];
const SESSION_COOKIES = ['authjs.session-token', '__Secure-authjs.session-token'];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  const hasSession = req.cookies.getAll().some((c) => SESSION_COOKIES.some((name) => c.name === name || c.name.startsWith(`${name}.`)));
  if (hasSession) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = `?callbackUrl=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/student/:path*', '/recruiter/:path*', '/career-office/:path*', '/owner/:path*', '/dashboard'],
};
