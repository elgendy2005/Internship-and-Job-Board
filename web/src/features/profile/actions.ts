'use server';

import { updateOwnProfile } from '@ijb/api/domain';
import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/actions';

export async function updateProfileAction(input: { name: string; headline?: string; defaultCvUrl?: string }) {
  const r = await runAction((ctx) => updateOwnProfile(ctx, input), 'Profile saved');
  if (r.ok) revalidatePath('/student/profile');
  return r.ok ? { ok: true as const, message: r.message } : r;
}
