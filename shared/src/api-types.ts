/**
 * The HTTP contract between the API and its clients (web, changelog, tests).
 * Response shapes only: every value here is produced by the API and is safe to show
 * to the caller it was returned to. Nothing in this file carries business rules.
 */
import type {
  ApplicationStatus,
  AuditAction,
  ChangelogCategory,
  CompensationPeriod,
  ImageType,
  InternshipStatus,
  InternshipType,
  OrgStatus,
  PublishState,
  Role,
  RoleSource,
  UserStatus,
  WorkArrangement,
  WorkStatus,
} from './constants';
import type { InternshipSearchParams, StudentAccessPolicy } from './schemas';

// ---- envelope --------------------------------------------------------------------------------

/** Every error response from the API has this body. Messages are safe to display. */
export interface ApiErrorBody {
  error: { code: string; message: string; fieldErrors?: Record<string, string[]>; requestId?: string };
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

// ---- identity --------------------------------------------------------------------------------

/** The signed-in user as the API sees them on this request (reloaded from the database). */
export interface Actor {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: UserStatus;
  companyId: string | null;
  careerOfficeId: string | null;
}

export interface MeResponse {
  actor: Actor | null;
}

export interface AuthProviders {
  google: boolean;
  testLogin: boolean;
}

// ---- organizations ---------------------------------------------------------------------------

export interface AuthorizedEmailView {
  email: string;
  addedAt: string | null;
  /** The user currently signed up with this email, if any. */
  user: { id: string; name: string; role: string } | null;
}

export interface CompanyView {
  id: string;
  name: string;
  slug: string;
  description: string;
  website: string | null;
  logoUrl: string | null;
  industry: string;
  contactEmail: string;
  contactPhone: string | null;
  status: OrgStatus;
  createdAt: string | null;
  authorizedEmailCount: number;
}

export interface CareerOfficeView {
  id: string;
  name: string;
  university: string;
  description: string;
  contactEmail: string;
  status: OrgStatus;
  createdAt: string | null;
  adminEmailCount: number;
}

export type CompanyListItem = CompanyView & { recruiterCount: number; internshipCount: number };
export type CareerOfficeListItem = CareerOfficeView & { pendingCount: number };

export interface CompanyDetail {
  company: CompanyView;
  authorizedEmails: AuthorizedEmailView[];
  recruiters: { id: string; name: string; email: string; status: UserStatus; lastLoginAt: string | null }[];
  internships: { id: string; title: string; status: InternshipStatus; deadlineDate: string; applicationCount: number; createdAt: string | null }[];
  applicationCount: number;
}

export interface OwnCompany {
  company: CompanyView;
  recruiters: { id: string; name: string; email: string }[];
}

export interface CareerOfficeDetail {
  office: CareerOfficeView;
  adminEmails: AuthorizedEmailView[];
  postingCounts: Record<string, number>;
}

export interface NamedOption {
  id: string;
  name: string;
}

export interface CareerOfficeOption extends NamedOption {
  university: string;
}

// ---- internships -----------------------------------------------------------------------------

export interface ReviewEventView {
  decision: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'RESUBMITTED';
  reason: string | null;
  actorRole: string;
  at: string;
}

export interface InternshipView {
  id: string;
  title: string;
  description: string;
  company: { id: string; name: string; logoUrl: string | null; website: string | null; industry: string | null };
  careerOffice: { id: string; name: string } | null;
  location: string;
  workArrangement: WorkArrangement;
  type: InternshipType;
  skills: string[];
  qualifications: string[];
  requirements: string;
  durationWeeks: number;
  positions: number;
  deadlineDate: string;
  deadlineAt: string;
  compensation: { amount: number; currency: string; period: CompensationPeriod } | null;
  links: { label: string; url: string }[];
  status: InternshipStatus;
  rejectionReason: string | null;
  isOpen: boolean;
  /** Approved, open, and before the deadline at the time of the request. */
  acceptingApplications: boolean;
  deadlinePassed: boolean;
  /** Whole days until the deadline day ends (0 on the last day, -1 once passed), at request time. */
  daysLeft: number;
  applicationCount: number;
  createdAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  reviewHistory?: ReviewEventView[];
}

export type InternshipSearchResult = Page<InternshipView> & { params: InternshipSearchParams };

/** What the internship details page needs to know about the viewer. */
export interface InternshipViewerState {
  application: { id: string; status: ApplicationStatus } | null;
  saved: boolean;
}

export interface PublicStats {
  openInternships: number;
  companies: number;
  careerOffices: number;
  applications: number;
}

// ---- applications ----------------------------------------------------------------------------

export interface StatusChangeView {
  from: ApplicationStatus | null;
  to: ApplicationStatus;
  changedByRole: string;
  note: string | null;
  at: string;
}

export interface ApplicationView {
  id: string;
  status: ApplicationStatus;
  cvUrl: string;
  appliedAt: string;
  updatedAt: string;
  internship: { id: string; title: string; deadlineDate: string; location: string };
  company: { id: string; name: string; logoUrl: string | null };
  /** Only exposed to the recruiter of the company and to the Owner. */
  student?: { id: string; name: string; university: string | null; email?: string };
  history: StatusChangeView[];
  allowedNext: ApplicationStatus[];
  /** The latest note left for the student (e.g. a rejection reason). */
  latestNote: string | null;
}

export type MyApplicationsPage = Page<ApplicationView> & { counts: Record<ApplicationStatus, number> };

// ---- users, profile, audit -------------------------------------------------------------------

export interface UserView {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  role: Role;
  roleSource: RoleSource;
  status: UserStatus;
  university: string | null;
  company: { id: string; name: string } | null;
  careerOffice: { id: string; name: string } | null;
  createdAt: string | null;
  lastLoginAt: string | null;
}

export interface UserDetail {
  user: UserView;
  accounts: { provider: string; linkedAt: string | null; hostedDomain: string | null }[];
  applicationCount: number;
  activity: { id: string; action: AuditAction; summary: string; at: string; actorEmail: string | null | undefined }[];
}

export type OwnProfile = UserView & { headline: string | null; defaultCvUrl: string | null };

export interface AuditLogView {
  id: string;
  action: AuditAction;
  actorEmail: string;
  actorRole: string | null;
  targetType: string;
  targetId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  at: string;
}

export interface PlatformSettingsView {
  platformName: string;
  studentAccessPolicy: StudentAccessPolicy;
  universityDomains: { domain: string; name: string }[];
}

// ---- dashboards ------------------------------------------------------------------------------

export interface PlatformOverview {
  totals: {
    users: number;
    students: number;
    recruiters: number;
    careerOfficeAdmins: number;
    owners: number;
    companies: number;
    activeCompanies: number;
    careerOffices: number;
    internships: number;
    applications: number;
  };
  internshipsByStatus: Record<InternshipStatus, number>;
  applicationsByStatus: Record<ApplicationStatus, number>;
  trend: { date: string; registrations: number; applications: number }[];
  recentActivity: { id: string; action: string; summary: string; actorEmail: string; at: string }[];
}

export interface RecruiterStats {
  internshipsByStatus: Record<InternshipStatus, number>;
  applicationsByStatus: Record<ApplicationStatus, number>;
  /** Applications received per day over the last 30 days (platform timezone). */
  trend: { date: string; applications: number }[];
}

export type CareerOfficeStats = Record<InternshipStatus, number>;

export interface StudentStats {
  counts: Record<ApplicationStatus, number>;
  saved: number;
}

/** One line in a role's activity feed. `href` is a path inside the web app. */
export interface ActivityItem {
  id: string;
  kind: 'application' | 'status' | 'review' | 'submission' | 'audit';
  title: string;
  detail: string | null;
  at: string;
  href: string | null;
}

// ---- development journey ---------------------------------------------------------------------

export interface ChangelogImageView {
  id: string;
  key: string;
  origin: 'storage' | 'public';
  type: ImageType;
  pairId: string | null;
  caption: string;
  alt: string;
  order: number;
  width: number;
  height: number;
  mime: string;
  size: number;
  downloadName: string;
  source: string | null;
}

export interface ContributorView {
  memberId: string;
  name: string;
  contribution: string;
  verifiedAt: string | null;
}

export interface ChangelogEntryView {
  id: string;
  slug: string;
  chapter: number;
  title: string;
  tagline: string;
  date: string;
  dateIsVerified: boolean;
  sprint: number;
  category: ChangelogCategory;
  summary: string;
  problem: string;
  implementation: string;
  technical: string;
  collaboration: string;
  testing: string;
  storyIds: string[];
  workStatus: WorkStatus;
  publishState: PublishState;
  publishedAt: string | null;
  origin: 'static' | 'cms';
  contributors: ContributorView[];
  images: ChangelogImageView[];
  links: { kind: string; label: string; url: string }[];
  updatedAt: string | null;
}

export interface TeamMemberView {
  id: string;
  name: string;
  slug: string;
  roles: { role: string; fromSprint: number }[];
  githubUsername: string | null;
}

export interface JourneyStats {
  teamSize: number;
  milestones: number;
  totalMilestones: number;
  storiesCompleted: number;
  totalStories: number;
  storyPointsCompleted: number;
  releases: number;
  screenshots: number;
  firstDate: string | null;
  lastDate: string | null;
  days: number;
  sprints: number[];
  verified: number;
}

export interface JourneyData {
  entries: ChangelogEntryView[];
  team: TeamMemberView[];
  stats: JourneyStats;
}

export interface UploadResult {
  added: number;
}
