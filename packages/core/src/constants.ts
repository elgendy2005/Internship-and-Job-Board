/** Platform-wide enumerations. The single source of truth for every role and status. */

export const ROLES = ['OWNER', 'CAREER_OFFICE', 'RECRUITER', 'STUDENT'] as const;
export type Role = (typeof ROLES)[number];

/** How a user obtained their current role. Used to decide what sign-in may change. */
export const ROLE_SOURCES = ['DEFAULT', 'BOOTSTRAP', 'EMAIL_AUTHORIZATION', 'ADMIN_GRANT'] as const;
export type RoleSource = (typeof ROLE_SOURCES)[number];

export const USER_STATUSES = ['ACTIVE', 'SUSPENDED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const ORG_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type OrgStatus = (typeof ORG_STATUSES)[number];

export const INTERNSHIP_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type InternshipStatus = (typeof INTERNSHIP_STATUSES)[number];

export const APPLICATION_STATUSES = ['APPLIED', 'SHORTLISTED', 'INTERVIEW', 'OFFER', 'REJECTED'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const WORK_ARRANGEMENTS = ['REMOTE', 'ON_SITE', 'HYBRID'] as const;
export type WorkArrangement = (typeof WORK_ARRANGEMENTS)[number];

export const INTERNSHIP_TYPES = ['SUMMER', 'PART_TIME', 'FULL_TIME', 'CO_OP', 'RESEARCH'] as const;
export type InternshipType = (typeof INTERNSHIP_TYPES)[number];

export const COMPENSATION_PERIODS = ['MONTH', 'WEEK', 'HOUR', 'TOTAL'] as const;
export type CompensationPeriod = (typeof COMPENSATION_PERIODS)[number];

export const WORK_STATUSES = ['planned', 'in_progress', 'completed', 'verified'] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const PUBLISH_STATES = ['draft', 'published', 'archived'] as const;
export type PublishState = (typeof PUBLISH_STATES)[number];

export const IMAGE_TYPES = ['before', 'initial', 'improved', 'after', 'final', 'gallery'] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export const CHANGELOG_CATEGORIES = [
  'foundation',
  'feature',
  'security',
  'architecture',
  'ui',
  'bugfix',
  'testing',
  'devops',
  'collaboration',
  'release',
] as const;
export type ChangelogCategory = (typeof CHANGELOG_CATEGORIES)[number];

export const AUDIT_ACTIONS = [
  'USER_SIGNED_IN',
  'USER_ROLE_CHANGED',
  'USER_SUSPENDED',
  'USER_REACTIVATED',
  'OWNER_BOOTSTRAPPED',
  'COMPANY_CREATED',
  'COMPANY_UPDATED',
  'COMPANY_STATUS_CHANGED',
  'COMPANY_EMAIL_AUTHORIZED',
  'COMPANY_EMAIL_REVOKED',
  'CAREER_OFFICE_CREATED',
  'CAREER_OFFICE_UPDATED',
  'CAREER_OFFICE_STATUS_CHANGED',
  'CAREER_OFFICE_EMAIL_AUTHORIZED',
  'CAREER_OFFICE_EMAIL_REVOKED',
  'INTERNSHIP_CREATED',
  'INTERNSHIP_UPDATED',
  'INTERNSHIP_APPROVED',
  'INTERNSHIP_REJECTED',
  'INTERNSHIP_CLOSED',
  'APPLICATION_SUBMITTED',
  'APPLICATION_STATUS_CHANGED',
  'SETTINGS_UPDATED',
  'CHANGELOG_ENTRY_CREATED',
  'CHANGELOG_ENTRY_UPDATED',
  'CHANGELOG_ENTRY_PUBLISHED',
  'CHANGELOG_ENTRY_ARCHIVED',
  'CHANGELOG_IMAGE_UPLOADED',
  'CHANGELOG_IMAGE_REMOVED',
  'TEAM_MEMBER_UPDATED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** OIDC issuers Google uses for ID tokens. Anything else is rejected. */
export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'] as const;

/** Auth.js provider id for Google; it is also the callback path segment (/api/auth/callback/google). */
export const GOOGLE_PROVIDER_ID = 'google';

export const LABELS = {
  role: {
    OWNER: 'Owner',
    CAREER_OFFICE: 'Career Office',
    RECRUITER: 'Recruiter',
    STUDENT: 'Student',
  } satisfies Record<Role, string>,
  internshipStatus: {
    PENDING: 'Pending review',
    APPROVED: 'Approved',
    REJECTED: 'Rejected',
  } satisfies Record<InternshipStatus, string>,
  applicationStatus: {
    APPLIED: 'Applied',
    SHORTLISTED: 'Shortlisted',
    INTERVIEW: 'Interview',
    OFFER: 'Offer',
    REJECTED: 'Rejected',
  } satisfies Record<ApplicationStatus, string>,
  workArrangement: {
    REMOTE: 'Remote',
    ON_SITE: 'On-site',
    HYBRID: 'Hybrid',
  } satisfies Record<WorkArrangement, string>,
  internshipType: {
    SUMMER: 'Summer internship',
    PART_TIME: 'Part-time',
    FULL_TIME: 'Full-time',
    CO_OP: 'Co-op',
    RESEARCH: 'Research',
  } satisfies Record<InternshipType, string>,
  compensationPeriod: {
    MONTH: 'per month',
    WEEK: 'per week',
    HOUR: 'per hour',
    TOTAL: 'total',
  } satisfies Record<CompensationPeriod, string>,
  workStatus: {
    planned: 'Planned',
    in_progress: 'In progress',
    completed: 'Completed',
    verified: 'Verified',
  } satisfies Record<WorkStatus, string>,
} as const;
