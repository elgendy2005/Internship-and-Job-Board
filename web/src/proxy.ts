import { NextResponse, type NextRequest } from 'next/server';

/**
 * Coarse, fast gate: protected areas require a session cookie. This is NOT the security
 * boundary: the API validates the session against MongoDB and checks the role on every
 * request, and protected layouts ask the API who the visitor is before rendering.
 */
const PROTECTED = ['/student', '/recruiter', '/career-office', '/owner', '/dashboard'];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (req.cookies.has('ijb_session')) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = `?callbackUrl=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/student/:path*', '/recruiter/:path*', '/career-office/:path*', '/owner/:path*', '/dashboard'],
};
