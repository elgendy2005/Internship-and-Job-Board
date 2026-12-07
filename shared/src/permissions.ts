import type { Role } from './constants';

/**
 * Role -> capability matrix (coarse). Every service ALSO enforces a scope check
 * (own company, own office, own applications), which is what prevents IDOR.
 * Documented in docs/permissions-matrix.md and tested in tests/unit/permissions.test.ts.
 */
export const PERMISSIONS = {
  'internship:browse': ['OWNER', 'CAREER_OFFICE', 'RECRUITER', 'STUDENT'],
  'internship:create': ['RECRUITER'],
  'internship:edit-own': ['RECRUITER'],
  'internship:review': ['CAREER_OFFICE', 'OWNER'],
  'internship:view-all': ['OWNER'],
  'internship:save': ['STUDENT'],
  'application:apply': ['STUDENT'],
  'application:view-own': ['STUDENT'],
  'application:view-company': ['RECRUITER'],
  'application:update-status': ['RECRUITER'],
  'application:view-all': ['OWNER'],
  'company:view-own': ['RECRUITER'],
  'company:manage': ['OWNER'],
  'career-office:manage': ['OWNER'],
  'user:manage': ['OWNER'],
  'audit:view': ['OWNER'],
  'settings:manage': ['OWNER'],
  'analytics:view': ['OWNER'],
  'changelog:manage': ['OWNER'],
  'activity:view': ['OWNER', 'CAREER_OFFICE', 'RECRUITER', 'STUDENT'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** Landing page per role after sign-in. */
export const HOME_BY_ROLE: Record<Role, string> = {
  OWNER: '/owner',
  CAREER_OFFICE: '/career-office',
  RECRUITER: '/recruiter',
  STUDENT: '/student',
};
