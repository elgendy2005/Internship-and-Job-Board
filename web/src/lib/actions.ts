import 'server-only';
import { isDomainError } from '@ijb/shared';
import type { ServiceContext } from '@ijb/api/domain';
import { getServiceContext } from './session';

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/**
 * Run a service call from a Server Action and turn known domain errors into safe,
 * user-facing results. Unknown errors are logged on the server and never leaked.
 * (Server Actions are POST-only and Next.js checks their Origin against the host.)
 */
export async function runAction<T>(fn: (ctx: ServiceContext) => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    const ctx = await getServiceContext();
    const data = await fn(ctx);
    return { ok: true, data, message };
  } catch (err) {
    if (isDomainError(err)) return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
    console.error('[action] unexpected error', err);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}
