import { CHANGELOG_CATEGORIES, IMAGE_TYPES, PUBLISH_STATES, WORK_STATUSES } from '@ijb/core';
import mongoose, { type InferSchemaType, type Model, type Types } from 'mongoose';

const { Schema } = mongoose;

const imageSchema = new Schema({
  /** Storage key (path inside the storage adapter). The binary is never stored in MongoDB. */
  key: { type: String, required: true },
  /** 'storage': uploaded through the CMS (StorageAdapter). 'public': committed under apps/changelog/public. */
  origin: { type: String, enum: ['storage', 'public'], required: true, default: 'storage' },
  type: { type: String, enum: IMAGE_TYPES, required: true, default: 'gallery' },
  pairId: { type: String, default: null },
  caption: { type: String, default: '', maxlength: 300 },
  alt: { type: String, default: '', maxlength: 300 },
  order: { type: Number, required: true, default: 0 },
  width: { type: Number, required: true },
  height: { type: Number, required: true },
  mime: { type: String, required: true, enum: ['image/png', 'image/jpeg', 'image/webp'] },
  size: { type: Number, required: true },
  /** Optional download name stem, e.g. "IJB-5-google-oauth-after". */
  downloadName: { type: String, default: null },
  source: { type: String, default: null, maxlength: 300 },
  uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  uploadedAt: { type: Date, required: true, default: () => new Date() },
});

const contributorSchema = new Schema(
  {
    memberId: { type: Schema.Types.ObjectId, ref: 'TeamMember', required: true },
    contribution: { type: String, default: '', maxlength: 300 },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    verifiedAt: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false },
);

const changelogEntrySchema = new Schema(
  {
    slug: { type: String, required: true, lowercase: true, trim: true },
    chapter: { type: Number, required: true, min: 0 },
    title: { type: String, required: true, maxlength: 120 },
    tagline: { type: String, default: '', maxlength: 200 },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    /** True when the date is backed by evidence (commit timestamp, dated document). */
    dateIsVerified: { type: Boolean, default: false },
    sprint: { type: Number, required: true, min: 0 },
    category: { type: String, enum: CHANGELOG_CATEGORIES, required: true },
    summary: { type: String, required: true, maxlength: 600 },
    problem: { type: String, default: '' },
    implementation: { type: String, default: '' },
    technical: { type: String, default: '' },
    collaboration: { type: String, default: '' },
    testing: { type: String, default: '' },
    storyIds: { type: [String], default: [] },
    workStatus: { type: String, enum: WORK_STATUSES, required: true, default: 'planned' },
    publishState: { type: String, enum: PUBLISH_STATES, required: true, default: 'draft' },
    publishedAt: { type: Date, default: null },
    contributors: { type: [contributorSchema], default: [] },
    images: { type: [imageSchema], default: [] },
    links: {
      type: [
        new Schema(
          { kind: { type: String, enum: ['pr', 'commit', 'doc', 'other'] }, label: String, url: String },
          { _id: false },
        ),
      ],
      default: [],
    },
    /** 'static' entries come from content/entries/*.json; 'cms' entries come from the Owner editor. */
    origin: { type: String, enum: ['static', 'cms'], required: true, default: 'cms' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);
changelogEntrySchema.index({ slug: 1 }, { unique: true });
changelogEntrySchema.index({ publishState: 1, chapter: 1, date: 1 });

const teamMemberSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, lowercase: true },
    /** Role history, e.g. Product Owner from Sprint 0; rotation recorded with fromSprint. */
    roles: {
      type: [new Schema({ role: { type: String, required: true }, fromSprint: { type: Number, required: true } }, { _id: false })],
      default: [],
    },
    githubUsername: { type: String, default: null },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);
teamMemberSchema.index({ slug: 1 }, { unique: true });

export type ChangelogEntryDoc = InferSchemaType<typeof changelogEntrySchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export type ChangelogImageDoc = InferSchemaType<typeof imageSchema> & { _id: Types.ObjectId };
export type TeamMemberDoc = InferSchemaType<typeof teamMemberSchema> & { _id: Types.ObjectId };

export const ChangelogEntry: Model<ChangelogEntryDoc> =
  (mongoose.models.ChangelogEntry as Model<ChangelogEntryDoc>) ??
  mongoose.model<ChangelogEntryDoc>('ChangelogEntry', changelogEntrySchema);
export const TeamMember: Model<TeamMemberDoc> =
  (mongoose.models.TeamMember as Model<TeamMemberDoc>) ?? mongoose.model<TeamMemberDoc>('TeamMember', teamMemberSchema);
