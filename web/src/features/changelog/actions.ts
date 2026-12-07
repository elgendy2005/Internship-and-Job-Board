'use server';

import {
  createEntry,
  removeEntryImage,
  reorderEntryImages,
  setEntryContributors,
  setEntryPublishState,
  updateEntry,
  updateEntryImage,
  updateTeamMember,
  uploadEntryImages,
  type UploadFile,
} from '@ijb/api/domain';
import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/actions';

const done = (id: string) => {
  revalidatePath('/owner/changelog');
  revalidatePath(`/owner/changelog/${id}`);
};

export async function createEntryAction(input: unknown) {
  const r = await runAction((ctx) => createEntry(ctx, input), 'Draft created');
  if (!r.ok) return r;
  revalidatePath('/owner/changelog');
  return { ok: true as const, id: r.data!.id };
}

export async function updateEntryAction(id: string, input: unknown) {
  const r = await runAction((ctx) => updateEntry(ctx, id, input), 'Entry saved');
  if (r.ok) done(id);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

export async function setPublishStateAction(id: string, state: 'draft' | 'published' | 'archived') {
  const r = await runAction((ctx) => setEntryPublishState(ctx, id, state), state === 'published' ? 'Published' : state === 'archived' ? 'Archived' : 'Moved to drafts');
  if (r.ok) done(id);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

/** Multipart upload through a Server Action (POST-only, Origin-checked, size-limited in next.config). */
export async function uploadImagesAction(id: string, formData: FormData) {
  const files: UploadFile[] = [];
  for (const entry of formData.getAll('files')) {
    if (entry instanceof File && entry.size > 0) files.push({ buffer: Buffer.from(await entry.arrayBuffer()), filename: entry.name.slice(0, 120) });
  }
  const meta = { type: String(formData.get('type') ?? 'gallery'), caption: String(formData.get('caption') ?? ''), pairId: String(formData.get('pairId') ?? '') };
  const r = await runAction((ctx) => uploadEntryImages(ctx, id, files, meta), `${files.length} image(s) uploaded`);
  if (r.ok) done(id);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

export async function updateImageAction(id: string, imageId: string, input: unknown) {
  const r = await runAction((ctx) => updateEntryImage(ctx, id, imageId, input), 'Image updated');
  if (r.ok) done(id);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

export async function reorderImagesAction(id: string, orderedIds: string[]) {
  const r = await runAction((ctx) => reorderEntryImages(ctx, id, orderedIds), 'Order saved');
  if (r.ok) done(id);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

export async function removeImageAction(id: string, imageId: string) {
  const r = await runAction((ctx) => removeEntryImage(ctx, id, imageId), 'Image removed');
  if (r.ok) done(id);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

export async function setContributorsAction(id: string, list: { memberId: string; contribution: string }[]) {
  const r = await runAction((ctx) => setEntryContributors(ctx, id, list), 'Contributors verified');
  if (r.ok) done(id);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

export async function updateTeamMemberAction(memberId: string, input: unknown) {
  const r = await runAction((ctx) => updateTeamMember(ctx, memberId, input), 'Team member saved');
  if (r.ok) revalidatePath('/owner/team');
  return r.ok ? { ok: true as const, message: r.message } : r;
}
