import { HOME_BY_ROLE } from '@ijb/shared';
import { redirect } from 'next/navigation';
import { getActor } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Post-sign-in landing: send each role to its own home. */
export default async function DashboardRedirect() {
  const actor = await getActor();
  redirect(actor ? HOME_BY_ROLE[actor.role] : '/login');
}
