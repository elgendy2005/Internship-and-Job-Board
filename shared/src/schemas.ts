import { z } from 'zod';
import {
  APPLICATION_STATUSES,
  CHANGELOG_CATEGORIES,
  COMPENSATION_PERIODS,
  IMAGE_TYPES,
  INTERNSHIP_STATUSES,
  INTERNSHIP_TYPES,
  ORG_STATUSES,
  PUBLISH_STATES,
  ROLES,
  USER_STATUSES,
  WORK_ARRANGEMENTS,
  WORK_STATUSES,
} from './constants';
import { isValidDateString, postingDeadlineError } from './deadline';
import { checkSafeHttpsUrl } from './url-safety';

/**
 * Shared Zod schemas. The SAME schema validates the browser form (React Hook Form) and the
 * server action. The server is the authority, and the client only mirrors it for fast feedback.
 */

export const objectIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, { error: 'Invalid id.' });

const trimmed = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(min, { error: min <= 1 ? `${label} is required.` : `${label} must be at least ${min} characters.` })
    .max(max, { error: `${label} must be at most ${max} characters.` });

export const safeUrlSchema = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    const r = checkSafeHttpsUrl(value);
    if (!r.ok) ctx.addIssue({ code: 'custom', message: r.reason });
  });

const optionalSafeUrl = z.union([z.literal(''), safeUrlSchema]).optional().transform((v) => (v ? v : undefined));

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Enter a valid email address.' }).max(254));

// ---------------------------------------------------------------------------
// Internships (IJB-6, IJB-7)
// ---------------------------------------------------------------------------

const listOfStrings = (label: string, maxItems: number, maxLen: number, minItems = 0) =>
  z
    .array(z.string().trim().min(1).max(maxLen, { error: `Each ${label} must be at most ${maxLen} characters.` }))
    .max(maxItems, { error: `Add at most ${maxItems} ${label}s.` })
    .min(minItems, { error: minItems === 1 ? `Add at least one ${label}.` : `Add at least ${minItems} ${label}s.` })
    .transform((items) => Array.from(new Set(items.map((s) => s.trim()))));

export const internshipBaseSchema = z.object({
  title: trimmed(5, 120, 'Title'),
  description: trimmed(30, 5000, 'Description'),
  location: trimmed(2, 120, 'Location'),
  workArrangement: z.enum(WORK_ARRANGEMENTS, { error: 'Choose a work arrangement.' }),
  type: z.enum(INTERNSHIP_TYPES, { error: 'Choose an internship type.' }),
  skills: listOfStrings('skill', 20, 40, 1),
  qualifications: listOfStrings('qualification', 15, 200, 1),
  requirements: z.string().trim().max(2000, { error: 'Requirements must be at most 2000 characters.' }).default(''),
  durationWeeks: z.coerce
    .number({ error: 'Enter the duration in weeks.' })
    .int({ error: 'Duration must be a whole number of weeks.' })
    .min(1, { error: 'Duration must be at least 1 week.' })
    .max(104, { error: 'Duration must be at most 104 weeks.' }),
  positions: z.coerce
    .number({ error: 'Enter the number of positions.' })
    .int({ error: 'Positions must be a whole number.' })
    .min(1, { error: 'At least 1 position is required.' })
    .max(500, { error: 'At most 500 positions.' }),
  deadlineDate: z.string().refine(isValidDateString, { error: 'Enter a valid deadline date.' }),
  careerOfficeId: objectIdSchema,
  compensation: z
    .object({
      amount: z.coerce.number().min(0, { error: 'Amount cannot be negative.' }).max(10_000_000),
      currency: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{3}$/, { error: 'Use a 3-letter currency code, e.g. EGP.' }),
      period: z.enum(COMPENSATION_PERIODS),
    })
    .optional()
    .nullable(),
  links: z
    .array(z.object({ label: trimmed(1, 60, 'Link label'), url: safeUrlSchema }))
    .max(5, { error: 'Add at most 5 links.' })
    .default([]),
});

export type InternshipInput = z.output<typeof internshipBaseSchema>;
export type InternshipFormValues = z.input<typeof internshipBaseSchema>;

/** Adds the IJB-7 future-deadline rule, which depends on the clock and the platform timezone. */
export function makeInternshipSchema(clock: { now: Date; timeZone: string }) {
  return internshipBaseSchema.superRefine((value, ctx) => {
    const err = postingDeadlineError(value.deadlineDate, clock.now, clock.timeZone);
    if (err) ctx.addIssue({ code: 'custom', path: ['deadlineDate'], message: err });
  });
}

// ---------------------------------------------------------------------------
// Review (IJB-11, IJB-15)
// ---------------------------------------------------------------------------

export const reviewDecisionSchema = z.discriminatedUnion('decision', [
  z.object({ internshipId: objectIdSchema, decision: z.literal('APPROVE'), reason: z.string().trim().max(1000).optional() }),
  z.object({
    internshipId: objectIdSchema,
    decision: z.literal('REJECT'),
    reason: trimmed(10, 1000, 'Rejection reason'),
  }),
]);
export type ReviewDecisionInput = z.infer<typeof reviewDecisionSchema>;

// ---------------------------------------------------------------------------
// Applications (IJB-19..25)
// ---------------------------------------------------------------------------

export const applySchema = z.object({
  internshipId: objectIdSchema,
  cvUrl: safeUrlSchema,
});
export type ApplyInput = z.infer<typeof applySchema>;

export const statusUpdateSchema = z.object({
  applicationId: objectIdSchema,
  to: z.enum(APPLICATION_STATUSES),
  note: z.string().trim().max(1000, { error: 'Notes must be at most 1000 characters.' }).optional(),
});
export type StatusUpdateInput = z.infer<typeof statusUpdateSchema>;

// ---------------------------------------------------------------------------
// Discovery (IJB-8, IJB-9)
// ---------------------------------------------------------------------------

export const INTERNSHIP_SORTS = ['newest', 'deadline', 'title'] as const;
export const PAGE_SIZE = 12;

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .string()
    .optional()
    .transform((v) => ((values as readonly string[]).includes(v ?? '') ? (v as T[number]) : undefined));

export const internshipSearchSchema = z.object({
  q: z.string().trim().max(100).optional().transform((v) => v || undefined),
  company: z
    .string()
    .optional()
    .transform((v) => (v && /^[a-f0-9]{24}$/i.test(v) ? v : undefined)),
  location: z.string().trim().max(80).optional().transform((v) => v || undefined),
  type: optionalEnum(INTERNSHIP_TYPES),
  arrangement: optionalEnum(WORK_ARRANGEMENTS),
  skills: z
    .string()
    .max(300)
    .optional()
    .transform((v) =>
      v
        ? v
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 10)
        : [],
    ),
  sort: optionalEnum(INTERNSHIP_SORTS).transform((v) => v ?? 'newest'),
  page: z.coerce.number().int().min(1).max(1000).catch(1).default(1),
});
export type InternshipSearch = z.output<typeof internshipSearchSchema>;

// ---------------------------------------------------------------------------
// Owner administration
// ---------------------------------------------------------------------------

export const companySchema = z.object({
  name: trimmed(2, 120, 'Company name'),
  description: z.string().trim().max(2000).default(''),
  website: optionalSafeUrl,
  logoUrl: optionalSafeUrl,
  industry: trimmed(2, 80, 'Industry'),
  contactEmail: emailSchema,
  contactPhone: z.string().trim().max(30).optional().transform((v) => v || undefined),
});
export type CompanyInput = z.output<typeof companySchema>;

export const careerOfficeSchema = z.object({
  name: trimmed(2, 120, 'Office name'),
  university: trimmed(2, 160, 'University or organization'),
  description: z.string().trim().max(2000).default(''),
  contactEmail: emailSchema,
});
export type CareerOfficeInput = z.output<typeof careerOfficeSchema>;

export const authorizedEmailSchema = z.object({ email: emailSchema });

export const userAdminUpdateSchema = z.discriminatedUnion('role', [
  z.object({ userId: objectIdSchema, role: z.literal('STUDENT') }),
  z.object({ userId: objectIdSchema, role: z.literal('RECRUITER'), companyId: objectIdSchema }),
  z.object({ userId: objectIdSchema, role: z.literal('CAREER_OFFICE'), careerOfficeId: objectIdSchema }),
  z.object({ userId: objectIdSchema, role: z.literal('OWNER') }),
]);
export type UserAdminUpdate = z.infer<typeof userAdminUpdateSchema>;

export const userStatusSchema = z.object({
  userId: objectIdSchema,
  status: z.enum(USER_STATUSES),
  reason: z.string().trim().max(500).optional(),
});

export const orgStatusSchema = z.object({ id: objectIdSchema, status: z.enum(ORG_STATUSES) });

export const STUDENT_ACCESS_POLICIES = ['ANY_ACCOUNT', 'VERIFIED_EMAIL', 'UNIVERSITY_EMAIL'] as const;
export type StudentAccessPolicy = (typeof STUDENT_ACCESS_POLICIES)[number];

export const settingsSchema = z.object({
  platformName: trimmed(2, 80, 'Platform name'),
  studentAccessPolicy: z.enum(STUDENT_ACCESS_POLICIES),
  universityDomains: z
    .array(
      z.object({
        domain: z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/, { error: 'Enter a domain like ecu.edu.eg' }),
        name: trimmed(2, 120, 'University name'),
      }),
    )
    .max(20),
});
export type SettingsInput = z.output<typeof settingsSchema>;

export const filterEnums = { ROLES, INTERNSHIP_STATUSES, APPLICATION_STATUSES, USER_STATUSES } as const;

// ---------------------------------------------------------------------------
// Changelog CMS
// ---------------------------------------------------------------------------

export const storyIdSchema = z.string().regex(/^IJB-\d{1,4}$/, { error: 'Use a Jira key like IJB-5.' });

export const changelogEntrySchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: 'Use lowercase words separated by dashes.' })
    .max(80),
  chapter: z.coerce.number().int().min(0).max(99),
  title: trimmed(3, 120, 'Title'),
  tagline: z.string().trim().max(200).default(''),
  date: z.string().refine(isValidDateString, { error: 'Enter a valid date.' }),
  dateIsVerified: z.boolean().default(false),
  sprint: z.coerce.number().int().min(0).max(10),
  category: z.enum(CHANGELOG_CATEGORIES),
  summary: trimmed(10, 600, 'Summary'),
  problem: z.string().trim().max(4000).default(''),
  implementation: z.string().trim().max(6000).default(''),
  technical: z.string().trim().max(6000).default(''),
  collaboration: z.string().trim().max(4000).default(''),
  testing: z.string().trim().max(4000).default(''),
  storyIds: z.array(storyIdSchema).max(15).default([]),
  workStatus: z.enum(WORK_STATUSES),
  links: z
    .array(z.object({ kind: z.enum(['pr', 'commit', 'doc', 'other']), label: trimmed(1, 80, 'Label'), url: safeUrlSchema }))
    .max(20)
    .default([]),
});
export type ChangelogEntryInput = z.output<typeof changelogEntrySchema>;

export const changelogImageMetaSchema = z.object({
  type: z.enum(IMAGE_TYPES),
  caption: z.string().trim().max(300).default(''),
  alt: z.string().trim().max(300).default(''),
  pairId: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{0,40}$/)
    .optional()
    .transform((v) => v || undefined),
});

export const publishStateSchema = z.enum(PUBLISH_STATES);
export const internshipStatusSchema = z.enum(INTERNSHIP_STATUSES);
export const roleSchema = z.enum(ROLES);

/** Flatten Zod issues to a field -> messages map that is safe to return to the client. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length ? issue.path.join('.') : '_form';
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

export type InternshipSearchParams = z.output<typeof internshipSearchSchema>;
