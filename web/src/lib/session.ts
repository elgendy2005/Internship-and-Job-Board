import 'server-only';
import { HOME_BY_ROLE, type Role } from '@ijb/shared';
import { connectDb } from '@ijb/api/database';
import { loadSessionActor, makeContext, type Actor, type ServiceContext } from '@ijb/api/domain';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { auth } from '@/auth';
import { env } from './env';

/**
 * The current user, reloaded from MongoDB once per request (React cache).
 * Returns null when signed out, suspended, or when the session version is stale.
 */
export const getActor = cache(async (): Promise<Actor | null> => {
  const session = await auth();
  const uid = session?.user?.id;
  if (!uid) return null;
  await connectDb();
  return loadSessionActor(uid, session.sv);
});

export const getServiceContext = cache(async (): Promise<ServiceContext> => {
  const actor = await getActor();
  await connectDb();
  return makeContext(actor, { timeZone: env.PLATFORM_TIMEZONE });
});

/** Gate a page or layout by role. This is a server-side check, never only a client one. */
export async function requireRole(roles: readonly Role[], callbackPath = '/'): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect(`/login?callbackUrl=${encodeURIComponent(callbackPath)}`);
  if (!roles.includes(actor.role)) redirect(`${HOME_BY_ROLE[actor.role]}?denied=1`);
  return actor;
}
