'use server';

import { applyToInternship, updateApplicationStatus } from '@ijb/api/domain';
import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/actions';

export async function applyAction(input: { internshipId: string; cvUrl: string }) {
  const r = await runAction((ctx) => applyToInternship(ctx, input), 'Application submitted');
  if (r.ok) {
    revalidatePath(`/internships/${input.internshipId}`);
    revalidatePath('/student/applications');
    return { ok: true as const, message: r.message, applicationId: r.data?.id };
  }
  return r;
}

export async function updateStatusAction(input: { applicationId: string; to: string; note?: string }) {
  const r = await runAction((ctx) => updateApplicationStatus(ctx, input), 'Status updated');
  if (r.ok) {
    revalidatePath(`/recruiter/applicants/${input.applicationId}`);
    revalidatePath('/recruiter/applicants');
  }
  return r.ok ? { ok: true as const, message: r.message } : r;
}
