import mongoose, { type InferSchemaType, type Model, type Types } from 'mongoose';

const { Schema } = mongoose;

/**
 * Links an external identity (provider + immutable subject id) to a User.
 * Accounts are never linked automatically by email.
 */
const accountSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: String, required: true, enum: ['google', 'test-login'] },
    providerAccountId: { type: String, required: true, maxlength: 255 },
    emailAtLink: { type: String, required: true, lowercase: true },
    hostedDomain: { type: String, default: null },
  },
  { timestamps: true },
);

accountSchema.index({ provider: 1, providerAccountId: 1 }, { unique: true });
accountSchema.index({ userId: 1 });

export type AccountDoc = InferSchemaType<typeof accountSchema> & { _id: Types.ObjectId };
export const Account: Model<AccountDoc> =
  (mongoose.models.Account as Model<AccountDoc>) ?? mongoose.model<AccountDoc>('Account', accountSchema);
