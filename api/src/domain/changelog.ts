import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  changelogEntrySchema,
  changelogImageMetaSchema,
  conflict,
  notFound,
  objectIdSchema,
  publishStateSchema,
  slugify,
  validation,
  type ChangelogCategory,
  type ImageType,
  type PublishState,
  type WorkStatus,
} from '@ijb/shared';
import { ChangelogEntry, isDuplicateKeyError, TeamMember, type ChangelogEntryDoc } from '@ijb/api/database';
import { getStorage } from '@ijb/api/storage';
import { z } from 'zod';
import { recordAudit } from './audit';
import { authorize, type ServiceContext } from './context';
import { consumeRateLimit, RATE_LIMITS } from './rate-limit';
import { iso, parseInput } from './util';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGES_PER_ENTRY = 40;
const FORMAT_TO_MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' } as const;
type ImageFormat = keyof typeof FORMAT_TO_MIME;

export interface ChangelogImageView {
  id: string;
  key: string;
  origin: 'storage' | 'public';
  type: ImageType;
  pairId: string | null;
  caption: string;
  alt: string;
  order: number;
  width: number;
  height: number;
  mime: string;
  size: number;
  downloadName: string;
  source: string | null;
}

export interface ContributorView {
  memberId: string;
  name: string;
  contribution: string;
  verifiedAt: string | null;
}

export interface ChangelogEntryView {
  id: string;
  slug: string;
  chapter: number;
  title: string;
  tagline: string;
  date: string;
  dateIsVerified: boolean;
  sprint: number;
  category: ChangelogCategory;
  summary: string;
  problem: string;
  implementation: string;
  technical: string;
  collaboration: string;
  testing: string;
  storyIds: string[];
  workStatus: WorkStatus;
  publishState: PublishState;
  publishedAt: string | null;
  origin: 'static' | 'cms';
  contributors: ContributorView[];
  images: ChangelogImageView[];
  links: { kind: string; label: string; url: string }[];
  updatedAt: string | null;
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** Meaningful download names, e.g. IJB-5-google-oauth-after.png. */
export function downloadNameFor(entry: { slug: string; storyIds?: string[] | null }, image: { type: string; downloadName?: string | null }, index: number): string {
  if (image.downloadName) return image.downloadName;
  const prefix = entry.storyIds?.[0] ? `${entry.storyIds[0]}-` : '';
  return `${prefix}${entry.slug}-${image.type}${index > 0 ? `-${index + 1}` : ''}`;
}

export function fileNameFor(image: Pick<ChangelogImageView, 'downloadName' | 'mime'>): string {
  return `${image.downloadName}.${EXT[image.mime] ?? 'png'}`;
}

type MemberLookup = Map<string, string>;

function view(doc: ChangelogEntryDoc, members: MemberLookup): ChangelogEntryView {
  const images = [...(doc.images ?? [])].sort((a, b) => a.order - b.order);
  const typeCounts = new Map<string, number>();
  return {
    id: doc._id.toString(),
    slug: doc.slug,
    chapter: doc.chapter,
    title: doc.title,
    tagline: doc.tagline ?? '',
    date: doc.date,
    dateIsVerified: doc.dateIsVerified ?? false,
    sprint: doc.sprint,
    category: doc.category as ChangelogCategory,
    summary: doc.summary,
    problem: doc.problem ?? '',
    implementation: doc.implementation ?? '',
    technical: doc.technical ?? '',
    collaboration: doc.collaboration ?? '',
    testing: doc.testing ?? '',
    storyIds: doc.storyIds ?? [],
    workStatus: doc.workStatus as WorkStatus,
    publishState: doc.publishState as PublishState,
    publishedAt: iso(doc.publishedAt),
    origin: (doc.origin ?? 'cms') as 'static' | 'cms',
    contributors: (doc.contributors ?? []).map((c) => ({
      memberId: c.memberId.toString(),
      name: members.get(c.memberId.toString()) ?? 'Unknown member',
      contribution: c.contribution ?? '',
      verifiedAt: iso(c.verifiedAt),
    })),
    images: images.map((img) => {
      const n = typeCounts.get(img.type) ?? 0;
      typeCounts.set(img.type, n + 1);
      return {
        id: String((img as { _id: unknown })._id),
        key: img.key,
        origin: (img.origin ?? 'storage') as 'storage' | 'public',
        type: img.type as ImageType,
        pairId: img.pairId ?? null,
        caption: img.caption ?? '',
        alt: img.alt || img.caption || doc.title,
        order: img.order,
        width: img.width,
        height: img.height,
        mime: img.mime,
        size: img.size,
        downloadName: downloadNameFor(doc, img, n),
        source: img.source ?? null,
      };
    }),
    links: (doc.links ?? []).map((l) => ({ kind: l.kind ?? 'other', label: l.label ?? l.url ?? '', url: l.url ?? '' })),
    updatedAt: iso(doc.updatedAt),
  };
}

async function memberLookup(): Promise<MemberLookup> {
  const members = await TeamMember.find({}, { name: 1 }).lean();
  return new Map(members.map((m) => [m._id.toString(), m.name]));
}

// ---------------------------------------------------------------------------
// Public reads (changelog site). Only PUBLISHED entries are ever returned.
// ---------------------------------------------------------------------------

export async function listPublishedEntries(): Promise<ChangelogEntryView[]> {
  const [docs, members] = await Promise.all([
    ChangelogEntry.find({ publishState: 'published' }).sort({ chapter: 1, date: 1 }).limit(200).lean(),
    memberLookup(),
  ]);
  return (docs as ChangelogEntryDoc[]).map((d) => view(d, members));
}

export async function getPublishedEntry(slug: string): Promise<ChangelogEntryView | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const [doc, members] = await Promise.all([ChangelogEntry.findOne({ slug, publishState: 'published' }).lean(), memberLookup()]);
  return doc ? view(doc as ChangelogEntryDoc, members) : null;
}

/** Is this storage key part of a published entry? The /media route serves nothing else. */
export async function isPublishedImageKey(key: string): Promise<boolean> {
  return !!(await ChangelogEntry.exists({ publishState: 'published', images: { $elemMatch: { key, origin: 'storage' } } }));
}

export async function listTeamMembers() {
  const docs = await TeamMember.find({}).sort({ order: 1, name: 1 }).lean();
  return docs.map((m) => ({
    id: m._id.toString(),
    name: m.name,
    slug: m.slug,
    roles: (m.roles ?? []).map((r) => ({ role: r.role, fromSprint: r.fromSprint })),
    githubUsername: m.githubUsername ?? null,
  }));
}

/** Read the bytes of a changelog image from whichever origin holds it. */
export async function readImageBytes(image: Pick<ChangelogImageView, 'key' | 'origin'>): Promise<Buffer | null> {
  if (image.origin === 'public') {
    const root = path.resolve(process.env.CHANGELOG_PUBLIC_DIR ?? path.join(process.cwd(), 'public'));
    const full = path.resolve(root, image.key);
    if (!full.startsWith(root + path.sep)) return null;
    try {
      return await readFile(full);
    } catch {
      return null;
    }
  }
  return getStorage().get(image.key);
}

// ---------------------------------------------------------------------------
// Owner CMS
// ---------------------------------------------------------------------------

export async function listAllEntries(ctx: ServiceContext, opts: { publishState?: PublishState } = {}) {
  authorize(ctx, 'changelog:manage');
  const filter: Record<string, unknown> = {};
  if (opts.publishState) filter.publishState = opts.publishState;
  const [docs, members] = await Promise.all([ChangelogEntry.find(filter).sort({ chapter: 1, date: 1 }).limit(300).lean(), memberLookup()]);
  return (docs as ChangelogEntryDoc[]).map((d) => view(d, members));
}

export async function getEntryForEdit(ctx: ServiceContext, entryId: string): Promise<ChangelogEntryView> {
  authorize(ctx, 'changelog:manage');
  const id = parseInput(objectIdSchema, entryId);
  const [doc, members] = await Promise.all([ChangelogEntry.findById(id).lean(), memberLookup()]);
  if (!doc) throw notFound('Entry not found.');
  return view(doc as ChangelogEntryDoc, members);
}

export async function createEntry(ctx: ServiceContext, input: unknown): Promise<ChangelogEntryView> {
  const actor = authorize(ctx, 'changelog:manage');
  const data = parseInput(changelogEntrySchema, input);
  try {
    const doc = await ChangelogEntry.create({ ...data, origin: 'cms', publishState: 'draft', updatedBy: actor.id });
    await recordAudit(actor, { action: 'CHANGELOG_ENTRY_CREATED', targetType: 'ChangelogEntry', targetId: doc._id.toString(), summary: `Changelog draft "${doc.title}" created` });
    return view(doc.toObject() as ChangelogEntryDoc, await memberLookup());
  } catch (err) {
    if (isDuplicateKeyError(err)) throw validation('Please correct the highlighted fields.', { slug: ['This slug is already used by another entry.'] });
    throw err;
  }
}

export async function updateEntry(ctx: ServiceContext, entryId: string, input: unknown): Promise<ChangelogEntryView> {
  const actor = authorize(ctx, 'changelog:manage');
  const id = parseInput(objectIdSchema, entryId);
  const data = parseInput(changelogEntrySchema, input);
  try {
    const doc = await ChangelogEntry.findByIdAndUpdate(id, { $set: { ...data, updatedBy: actor.id } }, { returnDocument: 'after', runValidators: true }).lean();
    if (!doc) throw notFound('Entry not found.');
    await recordAudit(actor, { action: 'CHANGELOG_ENTRY_UPDATED', targetType: 'ChangelogEntry', targetId: id, summary: `Changelog entry "${doc.title}" edited` });
    return view(doc as ChangelogEntryDoc, await memberLookup());
  } catch (err) {
    if (isDuplicateKeyError(err)) throw validation('Please correct the highlighted fields.', { slug: ['This slug is already used by another entry.'] });
    throw err;
  }
}

export async function setEntryPublishState(ctx: ServiceContext, entryId: string, state: unknown): Promise<ChangelogEntryView> {
  const actor = authorize(ctx, 'changelog:manage');
  const id = parseInput(objectIdSchema, entryId);
  const publishState = parseInput(publishStateSchema, state);
  const doc = await ChangelogEntry.findByIdAndUpdate(
    id,
    { $set: { publishState, ...(publishState === 'published' ? { publishedAt: ctx.now } : {}), updatedBy: actor.id } },
    { returnDocument: 'after' },
  ).lean();
  if (!doc) throw notFound('Entry not found.');
  await recordAudit(actor, {
    action: publishState === 'archived' ? 'CHANGELOG_ENTRY_ARCHIVED' : publishState === 'published' ? 'CHANGELOG_ENTRY_PUBLISHED' : 'CHANGELOG_ENTRY_UPDATED',
    targetType: 'ChangelogEntry',
    targetId: id,
    summary: `Changelog entry "${doc.title}" set to ${publishState}`,
  });
  return view(doc as ChangelogEntryDoc, await memberLookup());
}

export interface UploadFile {
  buffer: Buffer;
  filename: string;
}

/**
 * Validate by content (magic bytes via sharp), never by extension or client MIME type.
 * Re-encoding strips EXIF/GPS metadata. Only PNG, JPEG and WebP up to 8 MB are accepted.
 */
export async function processUpload(file: UploadFile): Promise<{ data: Buffer; mime: string; width: number; height: number }> {
  if (file.buffer.byteLength === 0) throw validation(`${file.filename}: the file is empty.`);
  if (file.buffer.byteLength > MAX_IMAGE_BYTES) throw validation(`${file.filename}: images must be 8 MB or smaller.`);
  const sharp = (await import('sharp')).default;
  let meta;
  try {
    meta = await sharp(file.buffer, { failOn: 'error' }).metadata();
  } catch {
    throw validation(`${file.filename}: not a valid image.`);
  }
  const format = meta.format as string | undefined;
  if (!format || !(format in FORMAT_TO_MIME)) throw validation(`${file.filename}: only PNG, JPEG and WebP images are accepted.`);
  if (!meta.width || !meta.height || meta.width > 8000 || meta.height > 8000) throw validation(`${file.filename}: image dimensions are not supported.`);
  const pipeline = sharp(file.buffer).rotate();
  const data =
    format === 'png'
      ? await pipeline.png({ compressionLevel: 9 }).toBuffer()
      : format === 'jpeg'
        ? await pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer()
        : await pipeline.webp({ quality: 88 }).toBuffer();
  const out = await sharp(data).metadata();
  return { data, mime: FORMAT_TO_MIME[format as ImageFormat], width: out.width ?? meta.width, height: out.height ?? meta.height };
}

export async function uploadEntryImages(ctx: ServiceContext, entryId: string, files: UploadFile[], meta: unknown = {}) {
  const actor = authorize(ctx, 'changelog:manage');
  await consumeRateLimit('upload', actor.id, { ...RATE_LIMITS.upload, now: ctx.now });
  const id = parseInput(objectIdSchema, entryId);
  const m = parseInput(changelogImageMetaSchema, meta);
  const entry = await ChangelogEntry.findById(id, { slug: 1, images: 1, title: 1 }).lean();
  if (!entry) throw notFound('Entry not found.');
  if (!files.length) throw validation('Choose at least one image.');
  if ((entry.images?.length ?? 0) + files.length > MAX_IMAGES_PER_ENTRY) throw conflict(`An entry can hold at most ${MAX_IMAGES_PER_ENTRY} images.`);

  const processed = await Promise.all(files.map(processUpload)); // validate everything before storing anything
  const storage = getStorage();
  let order = Math.max(-1, ...(entry.images ?? []).map((i) => i.order)) + 1;
  const images = [];
  for (const [i, p] of processed.entries()) {
    const key = `changelog/${entry.slug}/${randomBytes(8).toString('hex')}.${EXT[p.mime]}`;
    await storage.put(key, p.data, p.mime);
    images.push({
      key,
      origin: 'storage',
      type: m.type,
      pairId: m.pairId ?? null,
      caption: m.caption || files[i]!.filename.replace(/\.[a-z0-9]+$/i, '').slice(0, 300),
      alt: m.alt,
      order: order++,
      width: p.width,
      height: p.height,
      mime: p.mime,
      size: p.data.byteLength,
      uploadedBy: actor.id,
      uploadedAt: ctx.now,
    });
  }
  await ChangelogEntry.updateOne({ _id: id }, { $push: { images: { $each: images } } });
  await recordAudit(actor, {
    action: 'CHANGELOG_IMAGE_UPLOADED',
    targetType: 'ChangelogEntry',
    targetId: id,
    summary: `${images.length} screenshot(s) uploaded to "${entry.title}"`,
  });
  return getEntryForEdit(ctx, id);
}

const imageUpdateSchema = changelogImageMetaSchema.extend({ downloadName: z.string().trim().max(80).regex(/^[A-Za-z0-9-]*$/).optional() });

export async function updateEntryImage(ctx: ServiceContext, entryId: string, imageId: string, input: unknown) {
  authorize(ctx, 'changelog:manage');
  const id = parseInput(objectIdSchema, entryId);
  const imgId = parseInput(objectIdSchema, imageId);
  const data = parseInput(imageUpdateSchema, input);
  const r = await ChangelogEntry.updateOne(
    { _id: id, 'images._id': imgId },
    {
      $set: {
        'images.$.type': data.type,
        'images.$.caption': data.caption,
        'images.$.alt': data.alt,
        'images.$.pairId': data.pairId ?? null,
        'images.$.downloadName': data.downloadName ? slugify(data.downloadName, 80).replace(/^ijb/, 'IJB') : null,
      },
    },
  );
  if (!r.matchedCount) throw notFound('Image not found.');
  return getEntryForEdit(ctx, id);
}

export async function reorderEntryImages(ctx: ServiceContext, entryId: string, orderedIds: unknown) {
  authorize(ctx, 'changelog:manage');
  const id = parseInput(objectIdSchema, entryId);
  const ids = parseInput(z.array(objectIdSchema).max(MAX_IMAGES_PER_ENTRY), orderedIds);
  const entry = await ChangelogEntry.findById(id, { images: 1 });
  if (!entry) throw notFound('Entry not found.');
  const position = new Map(ids.map((v, i) => [v, i]));
  for (const img of entry.images) {
    const p = position.get(String(img._id));
    if (p !== undefined) img.order = p;
  }
  await entry.save();
  return getEntryForEdit(ctx, id);
}

export async function removeEntryImage(ctx: ServiceContext, entryId: string, imageId: string) {
  const actor = authorize(ctx, 'changelog:manage');
  const id = parseInput(objectIdSchema, entryId);
  const imgId = parseInput(objectIdSchema, imageId);
  const entry = await ChangelogEntry.findOneAndUpdate({ _id: id }, { $pull: { images: { _id: imgId } } }, { projection: { images: 1, title: 1 } }).lean();
  if (!entry) throw notFound('Entry not found.');
  const removed = entry.images?.find((i) => String((i as { _id: unknown })._id) === imgId);
  if (!removed) throw notFound('Image not found.');
  if ((removed.origin ?? 'storage') === 'storage') await getStorage().delete(removed.key);
  await recordAudit(actor, { action: 'CHANGELOG_IMAGE_REMOVED', targetType: 'ChangelogEntry', targetId: id, summary: `Screenshot removed from "${entry.title}"` });
  return getEntryForEdit(ctx, id);
}

const contributorsSchema = z.array(z.object({ memberId: objectIdSchema, contribution: z.string().trim().max(300).default('') })).max(10);

/** Only the Owner can attribute work, and every attribution records who verified it. */
export async function setEntryContributors(ctx: ServiceContext, entryId: string, input: unknown) {
  const actor = authorize(ctx, 'changelog:manage');
  const id = parseInput(objectIdSchema, entryId);
  const list = parseInput(contributorsSchema, input);
  const known = await TeamMember.countDocuments({ _id: { $in: list.map((c) => c.memberId) } });
  if (known !== new Set(list.map((c) => c.memberId)).size) throw validation('Unknown team member.');
  await ChangelogEntry.updateOne(
    { _id: id },
    { $set: { contributors: list.map((c) => ({ ...c, verifiedBy: actor.id, verifiedAt: ctx.now })) } },
  );
  await recordAudit(actor, { action: 'CHANGELOG_ENTRY_UPDATED', targetType: 'ChangelogEntry', targetId: id, summary: `Verified contributors updated (${list.length})` });
  return getEntryForEdit(ctx, id);
}

const teamMemberUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  githubUsername: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{0,39}$/)
    .optional()
    .transform((v) => v || null),
  roles: z.array(z.object({ role: z.string().trim().min(2).max(60), fromSprint: z.coerce.number().int().min(0).max(10) })).min(1).max(6),
});

export async function updateTeamMember(ctx: ServiceContext, memberId: string, input: unknown) {
  const actor = authorize(ctx, 'changelog:manage');
  const id = parseInput(objectIdSchema, memberId);
  const data = parseInput(teamMemberUpdateSchema, input);
  const doc = await TeamMember.findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after' }).lean();
  if (!doc) throw notFound('Team member not found.');
  await recordAudit(actor, { action: 'TEAM_MEMBER_UPDATED', targetType: 'TeamMember', targetId: id, summary: `Team member ${doc.name} updated` });
  return listTeamMembers();
}
