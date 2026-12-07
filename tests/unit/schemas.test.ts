import { describe, expect, it } from 'vitest';
import {
  applySchema,
  fieldErrorsOf,
  internshipSearchSchema,
  makeInternshipSchema,
  reviewDecisionSchema,
  statusUpdateSchema,
} from '@ijb/shared';

const OFFICE = '6573a1b2c3d4e5f6a7b8c9d0';
const clock = { now: new Date('2026-12-07T10:00:00Z'), timeZone: 'Africa/Cairo' };
const valid = {
  title: 'Frontend Engineering Intern',
  description: 'Work with our product team on a modern React and TypeScript codebase for ten weeks.',
  location: 'Cairo, Egypt',
  workArrangement: 'HYBRID',
  type: 'SUMMER',
  skills: ['React', 'TypeScript', 'React'],
  qualifications: ['Third-year computer science student'],
  requirements: '',
  durationWeeks: '10',
  positions: 2,
  deadlineDate: '2027-01-31',
  careerOfficeId: OFFICE,
  links: [],
};

// IJB-6 / IJB-7 - posting validation
describe('internship posting validation (IJB-6, IJB-7)', () => {
  const schema = makeInternshipSchema(clock);

  it('accepts a complete posting and de-duplicates skills', () => {
    const r = schema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.skills).toEqual(['React', 'TypeScript']);
      expect(r.data.durationWeeks).toBe(10);
    }
  });

  it('reports every missing required field', () => {
    const r = schema.safeParse({});
    expect(r.success).toBe(false);
    if (!r.success) {
      const errors = fieldErrorsOf(r.error);
      for (const f of ['title', 'description', 'location', 'workArrangement', 'type', 'durationWeeks', 'positions', 'careerOfficeId']) {
        expect(errors[f], f).toBeDefined();
      }
    }
  });

  it('rejects a deadline of today or in the past', () => {
    for (const deadlineDate of ['2026-12-07', '2025-01-01']) {
      const r = schema.safeParse({ ...valid, deadlineDate });
      expect(r.success).toBe(false);
      if (!r.success) expect(fieldErrorsOf(r.error).deadlineDate?.[0]).toMatch(/future/);
    }
  });

  it('rejects unsafe external links', () => {
    const r = schema.safeParse({ ...valid, links: [{ label: 'Info', url: 'javascript:alert(1)' }] });
    expect(r.success).toBe(false);
  });

  it('rejects zero positions and absurd durations', () => {
    expect(schema.safeParse({ ...valid, positions: 0 }).success).toBe(false);
    expect(schema.safeParse({ ...valid, durationWeeks: 500 }).success).toBe(false);
  });
});

describe('review decision (IJB-15)', () => {
  it('requires a reason to reject', () => {
    expect(reviewDecisionSchema.safeParse({ internshipId: OFFICE, decision: 'REJECT', reason: '' }).success).toBe(false);
    expect(reviewDecisionSchema.safeParse({ internshipId: OFFICE, decision: 'REJECT', reason: 'Too short' }).success).toBe(false);
    expect(
      reviewDecisionSchema.safeParse({ internshipId: OFFICE, decision: 'REJECT', reason: 'The stipend information is missing.' }).success,
    ).toBe(true);
  });
  it('does not require a reason to approve', () => {
    expect(reviewDecisionSchema.safeParse({ internshipId: OFFICE, decision: 'APPROVE' }).success).toBe(true);
  });
});

describe('apply and status update input', () => {
  it('requires a safe https CV link (IJB-19)', () => {
    expect(applySchema.safeParse({ internshipId: OFFICE, cvUrl: 'https://example.com/cv.pdf' }).success).toBe(true);
    expect(applySchema.safeParse({ internshipId: OFFICE, cvUrl: 'ftp://example.com/cv.pdf' }).success).toBe(false);
    expect(applySchema.safeParse({ internshipId: 'not-an-id', cvUrl: 'https://example.com/cv.pdf' }).success).toBe(false);
  });
  it('accepts only known statuses', () => {
    expect(statusUpdateSchema.safeParse({ applicationId: OFFICE, to: 'HIRED' }).success).toBe(false);
  });
});

describe('search parameters (IJB-9)', () => {
  it('sanitises unknown values instead of failing', () => {
    const r = internshipSearchSchema.parse({ type: 'NOPE', sort: 'random', page: '-4', company: 'x', skills: 'React, Node ,,' });
    expect(r).toMatchObject({ type: undefined, sort: 'newest', page: 1, company: undefined, skills: ['React', 'Node'] });
  });
});
