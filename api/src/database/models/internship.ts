import { COMPENSATION_PERIODS, INTERNSHIP_STATUSES, INTERNSHIP_TYPES, WORK_ARRANGEMENTS } from '@ijb/shared';
import mongoose, { type InferSchemaType, type Model, type Types } from 'mongoose';

const { Schema } = mongoose;

const reviewEventSchema = new Schema(
  {
    decision: { type: String, enum: ['SUBMITTED', 'APPROVED', 'REJECTED', 'RESUBMITTED'], required: true },
    reason: { type: String, default: null, maxlength: 1000 },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, required: true },
    at: { type: Date, required: true, default: () => new Date() },
  },
  { _id: false },
);

const internshipSchema = new Schema(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    careerOfficeId: { type: Schema.Types.ObjectId, ref: 'CareerOffice', required: true },
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 120 },
    description: { type: String, required: true, minlength: 30, maxlength: 5000 },
    location: { type: String, required: true, trim: true, maxlength: 120 },
    workArrangement: { type: String, enum: WORK_ARRANGEMENTS, required: true },
    type: { type: String, enum: INTERNSHIP_TYPES, required: true },
    skills: { type: [String], default: [], validate: (v: string[]) => v.length >= 1 && v.length <= 20 },
    /** Lower-cased copy of skills for case-insensitive exact filtering. */
    skillsNormalized: { type: [String], default: [] },
    qualifications: { type: [String], default: [] },
    requirements: { type: String, default: '', maxlength: 2000 },
    durationWeeks: { type: Number, required: true, min: 1, max: 104 },
    positions: { type: Number, required: true, min: 1, max: 500 },
    /** Calendar date (YYYY-MM-DD) as entered. */
    deadlineDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    /** End of the deadline day in the platform timezone. Applications are accepted while now <= deadlineAt. */
    deadlineAt: { type: Date, required: true },
    compensation: {
      type: new Schema(
        {
          amount: { type: Number, min: 0, required: true },
          currency: { type: String, required: true, match: /^[A-Z]{3}$/ },
          period: { type: String, enum: COMPENSATION_PERIODS, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    links: {
      type: [new Schema({ label: { type: String, required: true }, url: { type: String, required: true } }, { _id: false })],
      default: [],
    },
    status: { type: String, enum: INTERNSHIP_STATUSES, required: true, default: 'PENDING' },
    rejectionReason: { type: String, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewHistory: { type: [reviewEventSchema], default: [] },
    /** Recruiters can close a posting early; closed postings accept no applications. */
    isOpen: { type: Boolean, required: true, default: true },
    applicationCount: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true },
);

internshipSchema.index({ companyId: 1, createdAt: -1 });
internshipSchema.index({ status: 1, createdAt: -1 });
internshipSchema.index({ status: 1, careerOfficeId: 1, createdAt: 1 });
internshipSchema.index({ deadlineAt: 1 });
internshipSchema.index({ createdAt: -1 });
internshipSchema.index({ skillsNormalized: 1 });
internshipSchema.index(
  { title: 'text', description: 'text', skills: 'text', location: 'text' },
  { weights: { title: 10, skills: 5, location: 2, description: 1 }, name: 'internship_text' },
);

internshipSchema.pre('validate', function () {
  this.skillsNormalized = (this.skills ?? []).map((s) => s.toLowerCase());
});

export type InternshipDoc = InferSchemaType<typeof internshipSchema> & {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};
export const Internship: Model<InternshipDoc> =
  (mongoose.models.Internship as Model<InternshipDoc>) ?? mongoose.model<InternshipDoc>('Internship', internshipSchema);
