'use server';

import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/actions';
import { api } from '@/lib/api/server';

export async function updateProfileAction(input: { name: string; headline?: string; defaultCvUrl?: string }) {
  const r = await runAction(() => api('/me/profile', { method: 'PATCH', body: input }), 'Profile saved');
  if (r.ok) revalidatePath('/student/profile');
  return r.ok ? { ok: true as const, message: r.message } : r;
}
