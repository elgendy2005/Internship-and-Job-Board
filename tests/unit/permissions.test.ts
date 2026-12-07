import { describe, expect, it } from 'vitest';
import { can, PERMISSIONS, ROLES } from '@ijb/shared';

describe('permissions matrix', () => {
  it('only recruiters create postings and update application statuses', () => {
    expect(ROLES.filter((r) => can(r, 'internship:create'))).toEqual(['RECRUITER']);
    expect(ROLES.filter((r) => can(r, 'application:update-status'))).toEqual(['RECRUITER']);
  });
  it('only students apply', () => {
    expect(ROLES.filter((r) => can(r, 'application:apply'))).toEqual(['STUDENT']);
  });
  it('only career office and owner review postings', () => {
    expect(ROLES.filter((r) => can(r, 'internship:review')).sort()).toEqual(['CAREER_OFFICE', 'OWNER']);
  });
  it('reserves every management capability for the owner', () => {
    for (const p of ['company:manage', 'career-office:manage', 'user:manage', 'audit:view', 'settings:manage', 'changelog:manage'] as const) {
      expect(PERMISSIONS[p]).toEqual(['OWNER']);
    }
  });
});
