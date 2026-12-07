'use server';

import { createInternship, reviewInternship, setInternshipOpen, updateInternship } from '@ijb/api/domain';
import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/actions';

export async function saveInternshipAction(args: { mode: 'create' | 'edit'; internshipId?: string; input: unknown }) {
  const r = await runAction((ctx) =>
    args.mode === 'create' ? createInternship(ctx, args.input) : updateInternship(ctx, String(args.internshipId ?? ''), args.input),
  );
  if (!r.ok) return r;
  revalidatePath('/recruiter/internships');
  return { ok: true as const, id: r.data!.id };
}

export async function setOpenAction(internshipId: string, isOpen: boolean) {
  const r = await runAction((ctx) => setInternshipOpen(ctx, internshipId, isOpen), isOpen ? 'Posting reopened' : 'Posting closed');
  if (r.ok) revalidatePath(`/recruiter/internships/${internshipId}`);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

export async function reviewAction(input: { internshipId: string; decision: 'APPROVE' | 'REJECT'; reason?: string }) {
  const r = await runAction((ctx) => reviewInternship(ctx, input), input.decision === 'APPROVE' ? 'Posting approved' : 'Posting rejected');
  if (r.ok) {
    revalidatePath('/career-office');
    revalidatePath('/career-office/pending');
    revalidatePath('/owner/review');
    revalidatePath('/internships');
  }
  return r.ok ? { ok: true as const, message: r.message } : r;
}
