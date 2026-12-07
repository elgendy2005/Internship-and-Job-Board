import 'server-only';
import { ApiError } from './api/server';

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/**
 * Run an API call from a Server Action and turn API errors into safe, user-facing results.
 * (Server Actions are POST-only and Next.js checks their Origin against the host.)
 */
export async function runAction<T>(fn: () => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data, message };
  } catch (err) {
    if (err instanceof ApiError) return { ok: false, error: err.message, fieldErrors: err.fieldErrors };
    console.error('[action] unexpected error', err);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}
