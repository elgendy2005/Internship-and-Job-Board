import 'server-only';
import { STORIES } from '@ijb/shared';
import { connectDb } from '@ijb/api/database';
import { listPublishedEntries, listTeamMembers, type ChangelogEntryView } from '@ijb/api/domain';
import { cache } from 'react';

export const getJourney = cache(async () => {
  await connectDb();
  const [entries, team] = await Promise.all([listPublishedEntries(), listTeamMembers()]);
  return { entries, team, stats: computeStats(entries, team.length) };
});

const DONE = new Set(['completed', 'verified']);

/** Every number on the site is derived from published entries. Nothing is hard-coded. */
export function computeStats(entries: ChangelogEntryView[], teamSize: number) {
  const done = entries.filter((e) => DONE.has(e.workStatus));
  const storyIds = new Set(done.flatMap((e) => e.storyIds).filter((id) => STORIES.some((s) => s.id === id)));
  const dates = entries.map((e) => e.date).sort();
  const first = dates[0];
  const last = dates.at(-1);
  const days = first && last ? Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1 : 0;
  return {
    teamSize,
    milestones: done.length,
    totalMilestones: entries.length,
    storiesCompleted: storyIds.size,
    totalStories: STORIES.length,
    storyPointsCompleted: STORIES.filter((s) => storyIds.has(s.id)).reduce((a, s) => a + s.points, 0),
    releases: done.filter((e) => e.category === 'release').length,
    screenshots: entries.reduce((a, e) => a + e.images.length, 0),
    firstDate: first ?? null,
    lastDate: last ?? null,
    days,
    sprints: [...new Set(entries.map((e) => e.sprint))].sort((a, b) => a - b),
    verified: entries.filter((e) => e.workStatus === 'verified').length,
  };
}
