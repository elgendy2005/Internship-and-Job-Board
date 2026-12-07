import { ORG_STATUSES } from '@ijb/shared';
import mongoose, { type InferSchemaType, type Model, type Types } from 'mongoose';

const { Schema } = mongoose;

const authorizedEmailSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    addedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    addedAt: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false },
);

const companySchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', maxlength: 2000 },
    website: { type: String, default: null },
    logoUrl: { type: String, default: null },
    industry: { type: String, required: true, maxlength: 80 },
    contactEmail: { type: String, required: true, lowercase: true },
    contactPhone: { type: String, default: null, maxlength: 30 },
    authorizedEmails: { type: [authorizedEmailSchema], default: [] },
    status: { type: String, enum: ORG_STATUSES, required: true, default: 'ACTIVE' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
companySchema.index({ slug: 1 }, { unique: true });
// One company per authorized email. Multikey unique index; `sparse` skips companies with no emails.
companySchema.index({ 'authorizedEmails.email': 1 }, { unique: true, sparse: true });
companySchema.index({ status: 1, name: 1 });

const careerOfficeSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    university: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: '', maxlength: 2000 },
    contactEmail: { type: String, required: true, lowercase: true },
    adminEmails: { type: [authorizedEmailSchema], default: [] },
    status: { type: String, enum: ORG_STATUSES, required: true, default: 'ACTIVE' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);
careerOfficeSchema.index({ 'adminEmails.email': 1 }, { unique: true, sparse: true });
careerOfficeSchema.index({ status: 1, name: 1 });

export type CompanyDoc = InferSchemaType<typeof companySchema> & { _id: Types.ObjectId; createdAt: Date; updatedAt: Date };
export type CareerOfficeDoc = InferSchemaType<typeof careerOfficeSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const Company: Model<CompanyDoc> =
  (mongoose.models.Company as Model<CompanyDoc>) ?? mongoose.model<CompanyDoc>('Company', companySchema);
export const CareerOffice: Model<CareerOfficeDoc> =
  (mongoose.models.CareerOffice as Model<CareerOfficeDoc>) ?? mongoose.model<CareerOfficeDoc>('CareerOffice', careerOfficeSchema);
