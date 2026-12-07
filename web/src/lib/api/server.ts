import 'server-only';
import type { Actor, ApiErrorBody, AuthProviders, MeResponse, Role } from '@ijb/shared';
import { HOME_BY_ROLE } from '@ijb/shared';
import { cookies, headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { env } from '../env';

/** An error answered by the API. `message` is always safe to show to the user. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Query = Record<string, string | number | boolean | null | undefined | string[]>;
export interface ApiInit {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Query;
  body?: unknown;
  /** Return the raw Response (for Set-Cookie relaying, CSV, …) instead of parsed JSON. */
  raw?: boolean;
}

function buildUrl(path: string, query?: Query): string {
  const url = new URL(`/api${path}`, env.API_INTERNAL_URL);
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v === undefined || v === null || v === '') continue;
    url.searchParams.set(k, Array.isArray(v) ? v.join(',') : String(v));
  }
  return url.toString();
}

/**
 * Server-side call to the API on behalf of the current visitor: forwards their cookies
 * (the API owns the session) and the CSRF header the API requires on writes.
 */
export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  const forwardedFor = h.get('x-forwarded-for');
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const res = await fetch(buildUrl(path, init.query), {
    method: init.method ?? 'GET',
    headers: {
      cookie: jar.toString(),
      'x-ijb-csrf': '1',
      accept: 'application/json',
      ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      ...(init.body !== undefined && !isForm ? { 'content-type': 'application/json' } : {}),
    },
    body: init.body === undefined ? undefined : isForm ? (init.body as FormData) : JSON.stringify(init.body),
    cache: 'no-store',
    redirect: 'manual',
  });
  if (init.raw) return res as unknown as T;
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function toApiError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> = {};
  try {
    body = (await res.json()) as ApiErrorBody;
  } catch {
    /* non-JSON error */
  }
  const e = body.error;
  return new ApiError(res.status, e?.code ?? `HTTP_${res.status}`, e?.message ?? 'Something went wrong. Please try again.', e?.fieldErrors);
}

/**
 * For pages: a 404 from the API becomes the Next.js not-found page and a 401 sends the
 * visitor to sign in. Anything else propagates to the error boundary.
 */
export async function load<T>(path: string, init: ApiInit = {}, callbackPath?: string): Promise<T> {
  try {
    return await api<T>(path, init);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    if (err instanceof ApiError && err.status === 401) redirect(`/login${callbackPath ? `?callbackUrl=${encodeURIComponent(callbackPath)}` : ''}`);
    if (err instanceof ApiError && err.status === 403 && err.code !== 'CSRF') redirect('/dashboard?denied=1');
    throw err;
  }
}

/** The signed-in user, reloaded by the API from MongoDB. Cached for the duration of one render. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const jar = await cookies();
  if (!jar.has('ijb_session')) return null;
  try {
    return (await api<MeResponse>('/me')).actor;
  } catch {
    return null;
  }
});

export const getProviders = cache(async (): Promise<AuthProviders> => {
  try {
    return await api<AuthProviders>('/auth/providers');
  } catch {
    return { google: false, testLogin: false };
  }
});

/** Gate a page or layout by role. The API enforces the same rule on every request. */
export async function requireRole(roles: readonly Role[], callbackPath = '/'): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect(`/login?callbackUrl=${encodeURIComponent(callbackPath)}`);
  if (!roles.includes(actor.role)) redirect(`${HOME_BY_ROLE[actor.role]}?denied=1`);
  return actor;
}
