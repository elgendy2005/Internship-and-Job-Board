import mongoose, { type InferSchemaType, type Model, type Types } from 'mongoose';

const { Schema } = mongoose;

/** A student's bookmark of an internship. Private to that student. */
const savedInternshipSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    internshipId: { type: Schema.Types.ObjectId, ref: 'Internship', required: true },
    savedAt: { type: Date, required: true, default: () => new Date() },
  },
  { versionKey: false },
);
savedInternshipSchema.index({ studentId: 1, internshipId: 1 }, { unique: true, name: 'one_save_per_student' });
savedInternshipSchema.index({ studentId: 1, savedAt: -1 });

export type SavedInternshipDoc = InferSchemaType<typeof savedInternshipSchema> & { _id: Types.ObjectId };
export const SavedInternship: Model<SavedInternshipDoc> =
  (mongoose.models.SavedInternship as Model<SavedInternshipDoc>) ??
  mongoose.model<SavedInternshipDoc>('SavedInternship', savedInternshipSchema);
