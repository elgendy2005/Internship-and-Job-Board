import { ROLE_SOURCES, ROLES, USER_STATUSES } from '@ijb/shared';
import mongoose, { type InferSchemaType, type Model, type Types } from 'mongoose';

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    emailVerified: { type: Boolean, required: true, default: false },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    image: { type: String, default: null },
    role: { type: String, enum: ROLES, required: true, default: 'STUDENT' },
    roleSource: { type: String, enum: ROLE_SOURCES, required: true, default: 'DEFAULT' },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', default: null },
    careerOfficeId: { type: Schema.Types.ObjectId, ref: 'CareerOffice', default: null },
    status: { type: String, enum: USER_STATUSES, required: true, default: 'ACTIVE' },
    suspendedReason: { type: String, default: null, maxlength: 500 },
    /** Verified university badge (e.g. "Egyptian Chinese University"). Informational only. */
    university: { type: String, default: null },
    /** Incremented to invalidate every existing session for this user. */
    sessionVersion: { type: Number, required: true, default: 1 },
    lastLoginAt: { type: Date, default: null },
    /** Students: optional default CV link to prefill applications. */
    defaultCvUrl: { type: String, default: null, maxlength: 2048 },
    headline: { type: String, default: null, maxlength: 160 },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, createdAt: -1 });
userSchema.index({ companyId: 1 });
userSchema.index({ careerOfficeId: 1 });
userSchema.index({ createdAt: -1 });

userSchema.pre('validate', function () {
  if (this.role === 'RECRUITER' && !this.companyId) this.invalidate('companyId', 'A recruiter must belong to a company.');
  if (this.role === 'CAREER_OFFICE' && !this.careerOfficeId)
    this.invalidate('careerOfficeId', 'A career office admin must belong to an office.');
  if (this.role !== 'RECRUITER') this.companyId = null;
  if (this.role !== 'CAREER_OFFICE') this.careerOfficeId = null;
});

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId; createdAt: Date; updatedAt: Date };
export const User: Model<UserDoc> = (mongoose.models.User as Model<UserDoc>) ?? mongoose.model<UserDoc>('User', userSchema);
