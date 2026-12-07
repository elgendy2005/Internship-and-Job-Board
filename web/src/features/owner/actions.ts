'use server';

import {
  authorizeCareerOfficeEmail,
  authorizeCompanyEmail,
  changeUserRole,
  consumeRateLimit,
  createCareerOffice,
  createCompany,
  RATE_LIMITS,
  revokeCareerOfficeEmail,
  revokeCompanyEmail,
  setCareerOfficeStatus,
  setCompanyStatus,
  setUserStatus,
  updateCareerOffice,
  updateCompany,
  updateSettings,
  type ServiceContext,
} from '@ijb/api/domain';
import { revalidatePath } from 'next/cache';
import { runAction, type ActionResult } from '@/lib/actions';

/** Every owner mutation is rate limited per actor, on top of the service's own authorization. */
async function owner<T>(fn: (ctx: ServiceContext) => Promise<T>, paths: string[], message: string): Promise<ActionResult<T>> {
  const r = await runAction(async (ctx) => {
    if (ctx.actor) await consumeRateLimit('owner', ctx.actor.id, RATE_LIMITS.adminMutation);
    return fn(ctx);
  }, message);
  if (r.ok) for (const p of paths) revalidatePath(p);
  return r;
}

const strip = <T,>(r: ActionResult<T>) => (r.ok ? ({ ok: true as const, message: r.message } as const) : r);

export async function createCompanyAction(input: unknown) {
  const r = await owner((ctx) => createCompany(ctx, input), ['/owner/companies'], 'Company registered');
  return r.ok ? { ok: true as const, id: r.data!.id } : r;
}
export const updateCompanyAction = async (id: string, input: unknown) =>
  strip(await owner((ctx) => updateCompany(ctx, id, input), [`/owner/companies/${id}`], 'Company updated'));
export const setCompanyStatusAction = async (id: string, status: 'ACTIVE' | 'INACTIVE') =>
  strip(await owner((ctx) => setCompanyStatus(ctx, { id, status }), [`/owner/companies/${id}`, '/owner/companies'], status === 'ACTIVE' ? 'Company reactivated' : 'Company suspended'));
export const authorizeCompanyEmailAction = async (id: string, email: string) =>
  strip(await owner((ctx) => authorizeCompanyEmail(ctx, id, { email }), [`/owner/companies/${id}`], 'Email authorized'));
export const revokeCompanyEmailAction = async (id: string, email: string) =>
  strip(await owner((ctx) => revokeCompanyEmail(ctx, id, { email }), [`/owner/companies/${id}`], 'Access revoked'));

export async function createCareerOfficeAction(input: unknown) {
  const r = await owner((ctx) => createCareerOffice(ctx, input), ['/owner/career-offices'], 'Career office created');
  return r.ok ? { ok: true as const, id: r.data!.id } : r;
}
export const updateCareerOfficeAction = async (id: string, input: unknown) =>
  strip(await owner((ctx) => updateCareerOffice(ctx, id, input), [`/owner/career-offices/${id}`], 'Career office updated'));
export const setCareerOfficeStatusAction = async (id: string, status: 'ACTIVE' | 'INACTIVE') =>
  strip(await owner((ctx) => setCareerOfficeStatus(ctx, { id, status }), [`/owner/career-offices/${id}`, '/owner/career-offices'], status === 'ACTIVE' ? 'Office activated' : 'Office deactivated'));
export const authorizeOfficeEmailAction = async (id: string, email: string) =>
  strip(await owner((ctx) => authorizeCareerOfficeEmail(ctx, id, { email }), [`/owner/career-offices/${id}`], 'Administrator assigned'));
export const revokeOfficeEmailAction = async (id: string, email: string) =>
  strip(await owner((ctx) => revokeCareerOfficeEmail(ctx, id, { email }), [`/owner/career-offices/${id}`], 'Administrator removed'));

export const changeUserRoleAction = async (input: unknown) =>
  strip(await owner((ctx) => changeUserRole(ctx, input), ['/owner/users'], 'Role updated'));
export const setUserStatusAction = async (input: { userId: string; status: 'ACTIVE' | 'SUSPENDED'; reason?: string }) =>
  strip(await owner((ctx) => setUserStatus(ctx, input), ['/owner/users', `/owner/users/${input.userId}`], input.status === 'ACTIVE' ? 'Account reactivated' : 'Account suspended'));

export const updateSettingsAction = async (input: unknown) => strip(await owner((ctx) => updateSettings(ctx, input), ['/owner/settings'], 'Settings saved'));
