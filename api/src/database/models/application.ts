import { APPLICATION_STATUSES } from '@ijb/shared';
import mongoose, { type InferSchemaType, type Model, type Types } from 'mongoose';

const { Schema } = mongoose;

const statusChangeSchema = new Schema(
  {
    from: { type: String, enum: [...APPLICATION_STATUSES, null], default: null },
    to: { type: String, enum: APPLICATION_STATUSES, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedByRole: { type: String, required: true },
    note: { type: String, default: null, maxlength: 1000 },
    at: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false },
);

const applicationSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    internshipId: { type: Schema.Types.ObjectId, ref: 'Internship', required: true },
    /** Denormalised from the internship so every recruiter query is scoped by company. */
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
    cvUrl: { type: String, required: true, maxlength: 2048 },
    status: { type: String, enum: APPLICATION_STATUSES, required: true, default: 'APPLIED' },
    statusHistory: { type: [statusChangeSchema], default: [] },
    appliedAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: true },
);

// IJB-20: one application per student per internship, enforced by the database.
applicationSchema.index({ studentId: 1, internshipId: 1 }, { unique: true, name: 'one_application_per_student' });
applicationSchema.index({ internshipId: 1, appliedAt: -1 });
applicationSchema.index({ studentId: 1, appliedAt: -1 });
applicationSchema.index({ status: 1 });
applicationSchema.index({ companyId: 1, status: 1, appliedAt: -1 });

export type ApplicationDoc = InferSchemaType<typeof applicationSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export const Application: Model<ApplicationDoc> =
  (mongoose.models.Application as Model<ApplicationDoc>) ?? mongoose.model<ApplicationDoc>('Application', applicationSchema);
