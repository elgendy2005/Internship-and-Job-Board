import 'server-only';
import type { ChangelogEntryView, JourneyData } from '@ijb/shared';
import { cache } from 'react';

/**
 * The journey site is a frontend only: every chapter, image record and statistic comes from
 * the NestJS API (published entries only). Nothing here touches the database.
 */
const API = new URL(process.env.API_INTERNAL_URL || 'http://localhost:4000').origin;

async function get<T>(path: string): Promise<T | null> {
  const res = await fetch(`${API}/api${path}`, { cache: 'no-store', headers: { accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Journey API answered ${res.status} for ${path}`);
  return (await res.json()) as T;
}

export const getJourney = cache(async (): Promise<JourneyData> => (await get<JourneyData>('/journey'))!);

export const getEntry = cache((slug: string) => get<ChangelogEntryView>(`/journey/entries/${encodeURIComponent(slug)}`));
