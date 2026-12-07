'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { api, toApiError } from '@/lib/api/server';

function safeCallback(raw: FormDataEntryValue | null): string {
  const value = typeof raw === 'string' ? raw : '';
  // Only same-site relative paths: blocks open redirects such as //evil.example or https://...
  return value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : '/dashboard';
}

/** Copy the API's Set-Cookie headers onto this response, so the browser stores the session. */
async function relayCookies(res: Response) {
  const jar = await cookies();
  for (const line of res.headers.getSetCookie()) {
    const [pair, ...attrs] = line.split(';').map((s) => s.trim());
    const eq = pair!.indexOf('=');
    const name = pair!.slice(0, eq);
    const value = decodeURIComponent(pair!.slice(eq + 1));
    const opt: Record<string, string> = {};
    for (const a of attrs) {
      const i = a.indexOf('=');
      opt[(i === -1 ? a : a.slice(0, i)).toLowerCase()] = i === -1 ? 'true' : a.slice(i + 1);
    }
    jar.set(name, value, {
      httpOnly: 'httponly' in opt,
      secure: 'secure' in opt,
      sameSite: (opt.samesite?.toLowerCase() as 'lax' | 'strict' | 'none' | undefined) ?? 'lax',
      path: opt.path ?? '/',
      ...(opt['max-age'] ? { maxAge: Number(opt['max-age']) } : {}),
      ...(opt.expires && !opt['max-age'] ? { expires: new Date(opt.expires) } : {}),
    });
  }
}

/** Development/test only. The API answers 404 when test sign-in is disabled, so this fails closed. */
export async function signInWithTestAccount(formData: FormData) {
  const callbackUrl = safeCallback(formData.get('callbackUrl'));
  const res = await api<Response>('/auth/test-login', {
    method: 'POST',
    body: { email: String(formData.get('email') ?? ''), name: String(formData.get('name') ?? '') },
    raw: true,
  });
  if (!res.ok) {
    const err = await toApiError(res);
    redirect(`/login?error=${err.status === 404 ? 'Configuration' : 'CredentialsSignin'}&callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  await relayCookies(res);
  redirect(callbackUrl);
}

export async function signOutAction() {
  const res = await api<Response>('/auth/signout', { method: 'POST', raw: true }).catch(() => null);
  if (res) await relayCookies(res);
  (await cookies()).delete('ijb_session');
  redirect('/');
}
