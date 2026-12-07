'use server';

import type { ApplicationView } from '@ijb/shared';
import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/actions';
import { api } from '@/lib/api/server';

export async function applyAction(input: { internshipId: string; cvUrl: string }) {
  const r = await runAction(() => api<ApplicationView>('/applications', { method: 'POST', body: input }), 'Application submitted');
  if (r.ok) {
    revalidatePath(`/internships/${input.internshipId}`);
    revalidatePath('/student/applications');
    return { ok: true as const, message: r.message, applicationId: r.data?.id };
  }
  return r;
}

export async function updateStatusAction(input: { applicationId: string; to: string; note?: string }) {
  const { applicationId, ...body } = input;
  const r = await runAction(
    () => api<ApplicationView>(`/recruiter/applications/${encodeURIComponent(applicationId)}/status`, { method: 'POST', body }),
    'Status updated',
  );
  if (r.ok) {
    revalidatePath(`/recruiter/applicants/${applicationId}`);
    revalidatePath('/recruiter/applicants');
  }
  return r.ok ? { ok: true as const, message: r.message } : r;
}
