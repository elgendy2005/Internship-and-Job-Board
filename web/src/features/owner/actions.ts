'use server';

import type { CareerOfficeView, CompanyView } from '@ijb/shared';
import { revalidatePath } from 'next/cache';
import { runAction, type ActionResult } from '@/lib/actions';
import { api, type ApiInit } from '@/lib/api/server';

/** Owner mutations: the API authorizes and rate limits every one of them. */
async function owner<T>(path: string, init: ApiInit, paths: string[], message: string): Promise<ActionResult<T>> {
  const r = await runAction(() => api<T>(path, init), message);
  if (r.ok) for (const p of paths) revalidatePath(p);
  return r;
}

const strip = <T,>(r: ActionResult<T>) => (r.ok ? ({ ok: true as const, message: r.message } as const) : r);
const enc = encodeURIComponent;

export async function createCompanyAction(input: unknown) {
  const r = await owner<CompanyView>('/owner/companies', { method: 'POST', body: input }, ['/owner/companies'], 'Company registered');
  return r.ok ? { ok: true as const, id: r.data!.id } : r;
}
export const updateCompanyAction = async (id: string, input: unknown) =>
  strip(await owner(`/owner/companies/${enc(id)}`, { method: 'PATCH', body: input }, [`/owner/companies/${id}`], 'Company updated'));
export const setCompanyStatusAction = async (id: string, status: 'ACTIVE' | 'INACTIVE') =>
  strip(
    await owner(`/owner/companies/${enc(id)}/status`, { method: 'PATCH', body: { status } }, [`/owner/companies/${id}`, '/owner/companies'],
      status === 'ACTIVE' ? 'Company reactivated' : 'Company suspended'),
  );
export const authorizeCompanyEmailAction = async (id: string, email: string) =>
  strip(await owner(`/owner/companies/${enc(id)}/emails`, { method: 'POST', body: { email } }, [`/owner/companies/${id}`], 'Email authorized'));
export const revokeCompanyEmailAction = async (id: string, email: string) =>
  strip(await owner(`/owner/companies/${enc(id)}/emails/revoke`, { method: 'POST', body: { email } }, [`/owner/companies/${id}`], 'Access revoked'));

export async function createCareerOfficeAction(input: unknown) {
  const r = await owner<CareerOfficeView>('/owner/career-offices', { method: 'POST', body: input }, ['/owner/career-offices'], 'Career office created');
  return r.ok ? { ok: true as const, id: r.data!.id } : r;
}
export const updateCareerOfficeAction = async (id: string, input: unknown) =>
  strip(await owner(`/owner/career-offices/${enc(id)}`, { method: 'PATCH', body: input }, [`/owner/career-offices/${id}`], 'Career office updated'));
export const setCareerOfficeStatusAction = async (id: string, status: 'ACTIVE' | 'INACTIVE') =>
  strip(
    await owner(`/owner/career-offices/${enc(id)}/status`, { method: 'PATCH', body: { status } }, [`/owner/career-offices/${id}`, '/owner/career-offices'],
      status === 'ACTIVE' ? 'Office activated' : 'Office deactivated'),
  );
export const authorizeOfficeEmailAction = async (id: string, email: string) =>
  strip(await owner(`/owner/career-offices/${enc(id)}/emails`, { method: 'POST', body: { email } }, [`/owner/career-offices/${id}`], 'Administrator assigned'));
export const revokeOfficeEmailAction = async (id: string, email: string) =>
  strip(await owner(`/owner/career-offices/${enc(id)}/emails/revoke`, { method: 'POST', body: { email } }, [`/owner/career-offices/${id}`], 'Administrator removed'));

export const changeUserRoleAction = async (input: { userId?: string } & Record<string, unknown>) =>
  strip(await owner(`/owner/users/${enc(String(input.userId ?? ''))}/role`, { method: 'PATCH', body: input }, ['/owner/users', `/owner/users/${input.userId}`], 'Role updated'));
export const setUserStatusAction = async (input: { userId: string; status: 'ACTIVE' | 'SUSPENDED'; reason?: string }) =>
  strip(
    await owner(`/owner/users/${enc(input.userId)}/status`, { method: 'PATCH', body: input }, ['/owner/users', `/owner/users/${input.userId}`],
      input.status === 'ACTIVE' ? 'Account reactivated' : 'Account suspended'),
  );

export const updateSettingsAction = async (input: unknown) =>
  strip(await owner('/owner/settings', { method: 'PUT', body: input }, ['/owner/settings'], 'Settings saved'));
