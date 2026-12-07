'use server';

import { signIn, signOut } from '@/auth';
import { isTestAuthEnabled } from '@/lib/env';

function safeCallback(raw: FormDataEntryValue | null): string {
  const value = typeof raw === 'string' ? raw : '';
  // Only same-site relative paths: blocks open redirects such as //evil.example or https://...
  return value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/\\') ? value : '/dashboard';
}

export async function signInWithGoogle(formData: FormData) {
  await signIn('google', { redirectTo: safeCallback(formData.get('callbackUrl')) });
}

/** Development/test only. The provider does not exist in production, so this fails closed. */
export async function signInWithTestAccount(formData: FormData) {
  if (!isTestAuthEnabled()) throw new Error('Test sign-in is disabled.');
  await signIn('test-login', {
    email: String(formData.get('email') ?? ''),
    name: String(formData.get('name') ?? ''),
    redirectTo: safeCallback(formData.get('callbackUrl')),
  });
}

export async function signOutAction() {
  await signOut({ redirectTo: '/' });
}
