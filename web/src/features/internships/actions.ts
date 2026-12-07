'use server';

import type { InternshipView } from '@ijb/shared';
import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/actions';
import { api } from '@/lib/api/server';

export async function saveInternshipAction(args: { mode: 'create' | 'edit'; internshipId?: string; input: unknown }) {
  const r = await runAction(() =>
    args.mode === 'create'
      ? api<InternshipView>('/recruiter/internships', { method: 'POST', body: args.input })
      : api<InternshipView>(`/recruiter/internships/${encodeURIComponent(String(args.internshipId ?? ''))}`, { method: 'PATCH', body: args.input }),
  );
  if (!r.ok) return r;
  revalidatePath('/recruiter/internships');
  return { ok: true as const, id: r.data!.id };
}

export async function setOpenAction(internshipId: string, isOpen: boolean) {
  const r = await runAction(
    () => api(`/recruiter/internships/${encodeURIComponent(internshipId)}/open`, { method: 'PATCH', body: { isOpen } }),
    isOpen ? 'Posting reopened' : 'Posting closed',
  );
  if (r.ok) revalidatePath(`/recruiter/internships/${internshipId}`);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

export async function reviewAction(input: { internshipId: string; decision: 'APPROVE' | 'REJECT'; reason?: string }) {
  const { internshipId, ...decision } = input;
  const r = await runAction(
    () => api(`/review/${encodeURIComponent(internshipId)}/decision`, { method: 'POST', body: decision }),
    input.decision === 'APPROVE' ? 'Posting approved' : 'Posting rejected',
  );
  if (r.ok) {
    revalidatePath('/career-office');
    revalidatePath('/career-office/pending');
    revalidatePath('/owner/review');
    revalidatePath('/internships');
  }
  return r.ok ? { ok: true as const, message: r.message } : r;
}

/** Bookmark toggling for students (new in v0.3). */
export async function toggleSavedAction(internshipId: string, save: boolean) {
  const r = await runAction(
    () => api(`/me/saved/${encodeURIComponent(internshipId)}`, { method: save ? 'PUT' : 'DELETE' }),
    save ? 'Saved to your list' : 'Removed from saved',
  );
  if (r.ok) {
    revalidatePath('/student/saved');
    revalidatePath(`/internships/${internshipId}`);
  }
  return r.ok ? { ok: true as const, message: r.message } : r;
}
