import { STUDENT_ACCESS_POLICIES } from '@ijb/core';
import { model, models, Schema, type InferSchemaType, type Model, type Types } from 'mongoose';

const settingsSchema = new Schema(
  {
    key: { type: String, required: true, default: 'platform' },
    platformName: { type: String, required: true, default: 'Internship & Job Board' },
    studentAccessPolicy: { type: String, enum: STUDENT_ACCESS_POLICIES, required: true, default: 'ANY_ACCOUNT' },
    universityDomains: {
      type: [new Schema({ domain: { type: String, required: true }, name: { type: String, required: true } }, { _id: false })],
      default: [{ domain: 'ecu.edu.eg', name: 'Egyptian Chinese University' }],
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);
settingsSchema.index({ key: 1 }, { unique: true });

const rateLimitSchema = new Schema(
  {
    key: { type: String, required: true },
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);
rateLimitSchema.index({ key: 1 }, { unique: true });
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type SettingsDoc = InferSchemaType<typeof settingsSchema> & { _id: Types.ObjectId };
export const PlatformSettings: Model<SettingsDoc> =
  (models.PlatformSettings as Model<SettingsDoc>) ?? model<SettingsDoc>('PlatformSettings', settingsSchema);

export type RateLimitDoc = InferSchemaType<typeof rateLimitSchema>;
export const RateLimit: Model<RateLimitDoc> =
  (models.RateLimit as Model<RateLimitDoc>) ?? model<RateLimitDoc>('RateLimit', rateLimitSchema);
