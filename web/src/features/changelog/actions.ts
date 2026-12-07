'use server';

import type { ChangelogEntryView } from '@ijb/shared';
import { revalidatePath } from 'next/cache';
import { runAction } from '@/lib/actions';
import { api } from '@/lib/api/server';

const enc = encodeURIComponent;
const done = (id: string) => {
  revalidatePath('/owner/changelog');
  revalidatePath(`/owner/changelog/${id}`);
};

export async function createEntryAction(input: unknown) {
  const r = await runAction(() => api<ChangelogEntryView>('/owner/journey/entries', { method: 'POST', body: input }), 'Draft created');
  if (!r.ok) return r;
  revalidatePath('/owner/changelog');
  return { ok: true as const, id: r.data!.id };
}

async function entryCall(id: string, path: string, init: Parameters<typeof api>[1], message: string) {
  const r = await runAction(() => api(`/owner/journey/entries/${enc(id)}${path}`, init), message);
  if (r.ok) done(id);
  return r.ok ? { ok: true as const, message: r.message } : r;
}

export const updateEntryAction = async (id: string, input: unknown) => entryCall(id, '', { method: 'PATCH', body: input }, 'Entry saved');

export const setPublishStateAction = async (id: string, state: 'draft' | 'published' | 'archived') =>
  entryCall(id, '/publish-state', { method: 'PATCH', body: { publishState: state } }, state === 'published' ? 'Published' : state === 'archived' ? 'Archived' : 'Moved to drafts');

/** Multipart upload, forwarded to the API (which validates content, size and count). */
export async function uploadImagesAction(id: string, formData: FormData) {
  const out = new FormData();
  let count = 0;
  for (const entry of formData.getAll('files')) {
    if (entry instanceof File && entry.size > 0) {
      out.append('files', entry, entry.name.slice(0, 120));
      count++;
    }
  }
  out.append('meta', JSON.stringify({ type: String(formData.get('type') ?? 'gallery'), caption: String(formData.get('caption') ?? ''), pairId: String(formData.get('pairId') ?? '') }));
  return entryCall(id, '/images', { method: 'POST', body: out }, `${count} image(s) uploaded`);
}

export const updateImageAction = async (id: string, imageId: string, input: unknown) =>
  entryCall(id, `/images/${enc(imageId)}`, { method: 'PATCH', body: input }, 'Image updated');

export const reorderImagesAction = async (id: string, orderedIds: string[]) =>
  entryCall(id, '/images/order', { method: 'PUT', body: { ids: orderedIds } }, 'Order saved');

export const removeImageAction = async (id: string, imageId: string) => entryCall(id, `/images/${enc(imageId)}`, { method: 'DELETE' }, 'Image removed');

export const setContributorsAction = async (id: string, list: { memberId: string; contribution: string }[]) =>
  entryCall(id, '/contributors', { method: 'PUT', body: { contributors: list } }, 'Contributors verified');

export async function updateTeamMemberAction(memberId: string, input: unknown) {
  const r = await runAction(() => api(`/owner/journey/team/${enc(memberId)}`, { method: 'PATCH', body: input }), 'Team member saved');
  if (r.ok) revalidatePath('/owner/team');
  return r.ok ? { ok: true as const, message: r.message } : r;
}
