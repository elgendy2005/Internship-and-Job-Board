/**
 * Imports the verified static changelog content into MongoDB.
 *
 *   npm run changelog:import              insert missing team members and entries (idempotent)
 *   npm run changelog:import -- --update  also refresh existing STATIC entries from content/
 *                                          (contributors and publish state set by the Owner are kept)
 *
 * Sources: content/team.json, content/entries/*.json, and screenshots committed under
 * changelog/public/changelog/<chapter>/ (served as static files by the changelog site).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { changelogEntrySchema, fieldErrorsOf } from '@ijb/shared';
import { ChangelogEntry, connectDb, disconnectDb, syncIndexes, TeamMember } from '@ijb/api/database';
import sharp from 'sharp';

const update = process.argv.includes('--update');
const PUBLIC = path.resolve('changelog/public');

await connectDb();
await syncIndexes();

// ---- Team ---------------------------------------------------------------------------------
const team = JSON.parse(readFileSync('content/team.json', 'utf8')) as { members: { slug: string; name: string; order: number; roles: { role: string; fromSprint: number }[] }[] };
for (const m of team.members) {
  await TeamMember.updateOne({ slug: m.slug }, { $setOnInsert: m }, { upsert: true });
}
console.log(`✔ Team: ${team.members.length} members ensured (existing edits kept)`);

// ---- Entries ------------------------------------------------------------------------------
const MIME: Record<string, string> = { png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', webp: 'image/webp' };
let inserted = 0;
let refreshed = 0;
let skipped = 0;

for (const file of readdirSync('content/entries').filter((f) => f.endsWith('.json')).sort()) {
  const raw = JSON.parse(readFileSync(path.join('content/entries', file), 'utf8'));
  const parsed = changelogEntrySchema.safeParse(raw);
  if (!parsed.success) {
    console.error(`✖ ${file}:`, fieldErrorsOf(parsed.error));
    process.exitCode = 1;
    continue;
  }

  const images = [];
  for (const [order, img] of (raw.images as { file: string; type: string; caption: string; alt?: string; pairId?: string; downloadName?: string }[]).entries()) {
    const key = `changelog/${img.file}`.replace(/\\/g, '/');
    const full = path.join(PUBLIC, key);
    const meta = await sharp(full).metadata();
    images.push({
      key,
      origin: 'public',
      type: img.type,
      pairId: img.pairId ?? null,
      caption: img.caption,
      alt: img.alt ?? img.caption,
      order,
      width: meta.width,
      height: meta.height,
      mime: MIME[meta.format ?? ''] ?? 'image/png',
      size: statSync(full).size,
      downloadName: img.downloadName ?? null,
      source: 'Captured from the running application (fictional demo data) or the team’s Sprint 0 artifacts',
    });
  }

  const existing = await ChangelogEntry.findOne({ slug: parsed.data.slug });
  if (!existing) {
    await ChangelogEntry.create({
      ...parsed.data,
      images,
      origin: 'static',
      publishState: raw.publish ? 'published' : 'draft',
      publishedAt: raw.publish ? new Date() : null,
    });
    inserted++;
  } else if (update && existing.origin === 'static') {
    existing.set({ ...parsed.data, images });
    await existing.save();
    refreshed++;
  } else {
    skipped++;
  }
}

console.log(`✔ Entries: ${inserted} inserted, ${refreshed} refreshed, ${skipped} unchanged${update ? '' : ' (use --update to refresh static entries)'}`);
await disconnectDb();
