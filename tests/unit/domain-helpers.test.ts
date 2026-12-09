import { authorize, idOf, iso, makeContext, pageArgs, parseInput, requireCareerOfficeId, requireCompanyId, toPage } from '@ijb/api/domain';
import { isValidTimeZone, objectIdSchema, STORIES, storyById, TOTAL_STORY_POINTS } from '@ijb/shared';
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

describe('idOf (normalising references to string ids)', () => {
  const id = new Types.ObjectId();

  it.each([
    ['null', null, null],
    ['undefined', undefined, null],
    ['a string', 'abc', 'abc'],
    ['an ObjectId', id, id.toHexString()],
    ['a populated document', { _id: id, name: 'Acme' }, id.toHexString()],
    ['a nested populated reference', { _id: { _id: id } }, id.toHexString()],
    ['a number', 42, '42'],
  ])('handles %s', (_label, input, expected) => {
    expect(idOf(input)).toBe(expected);
  });

  it('returns null for a populated document whose _id is missing', () => {
    expect(idOf({ _id: null })).toBeNull();
  });
});

describe('pagination helpers', () => {
  it.each([
    [undefined, 20, { page: 1, pageSize: 20, skip: 0 }],
    [3, 20, { page: 3, pageSize: 20, skip: 40 }],
    [0, 20, { page: 1, pageSize: 20, skip: 0 }],
    [-4, 20, { page: 1, pageSize: 20, skip: 0 }],
    [2.9, 10, { page: 2, pageSize: 10, skip: 10 }],
    [1, 0, { page: 1, pageSize: 1, skip: 0 }],
    [2, 500, { page: 2, pageSize: 100, skip: 100 }],
  ])('pageArgs(%j, %j) clamps to a safe window', (page, size, expected) => {
    expect(pageArgs(page, size)).toEqual(expected);
  });

  it('honours a custom maximum page size', () => {
    expect(pageArgs(1, 50, 25).pageSize).toBe(25);
  });

  it('toPage reports at least one page and rounds up', () => {
    expect(toPage([], 0, 1, 20)).toEqual({ items: [], total: 0, page: 1, pageSize: 20, pageCount: 1 });
    expect(toPage(['a'], 41, 3, 20).pageCount).toBe(3);
  });
});

describe('parseInput and iso', () => {
  it('returns parsed data or a VALIDATION error with field messages', () => {
    const schema = z.object({ id: objectIdSchema, n: z.coerce.number().min(1) });
    expect(parseInput(schema, { id: '0123456789abcdef01234567', n: '2' })).toEqual({ id: '0123456789abcdef01234567', n: 2 });
    expect(() => parseInput(schema, { id: 'x', n: 0 })).toThrow(
      expect.objectContaining({ code: 'VALIDATION', fieldErrors: expect.objectContaining({ id: expect.any(Array), n: expect.any(Array) }) }),
    );
  });

  it('formats dates and passes through missing values', () => {
    expect(iso(new Date('2026-12-07T10:00:00Z'))).toBe('2026-12-07T10:00:00.000Z');
    expect(iso(null)).toBeNull();
    expect(iso(undefined)).toBeNull();
  });
});

describe('service context guards', () => {
  const actor = {
    id: '0123456789abcdef01234567',
    email: 'r@example.test',
    name: 'Recruiter',
    role: 'RECRUITER' as const,
    status: 'ACTIVE' as const,
    companyId: null,
    careerOfficeId: null,
  };

  it('defaults the clock and timezone when not given', () => {
    const ctx = makeContext(null);
    expect(ctx.actor).toBeNull();
    expect(Math.abs(ctx.now.getTime() - Date.now())).toBeLessThan(5_000);
    expect(isValidTimeZone(ctx.timeZone)).toBe(true);
  });

  it('refuses anonymous, suspended and unpermitted actors', () => {
    expect(() => authorize(makeContext(null), 'internship:create')).toThrow(expect.objectContaining({ code: 'UNAUTHENTICATED' }));
    expect(() => authorize(makeContext({ ...actor, status: 'SUSPENDED' }), 'internship:create')).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(() => authorize(makeContext(actor), 'internship:review')).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(authorize(makeContext(actor), 'internship:create')).toBe(actor);
  });

  it('requires organisation links for scoped roles', () => {
    expect(() => requireCompanyId(actor)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(() => requireCareerOfficeId(actor)).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(requireCompanyId({ ...actor, companyId: 'c1' })).toBe('c1');
    expect(requireCareerOfficeId({ ...actor, careerOfficeId: 'o1' })).toBe('o1');
  });
});

describe('isValidTimeZone', () => {
  it.each(['Africa/Cairo', 'UTC', 'America/New_York'])('accepts %s', (tz) => {
    expect(isValidTimeZone(tz)).toBe(true);
  });

  it.each(['Mars/Olympus_Mons', 'not a zone', 'GMT+99'])('rejects %s', (tz) => {
    expect(isValidTimeZone(tz)).toBe(false);
  });
});

describe('product backlog stories', () => {
  it('looks stories up by id', () => {
    expect(storyById('IJB-21')).toMatchObject({ title: 'Enforce Internship Application Deadline', points: 3, mvp: true });
    expect(storyById('IJB-999')).toBeUndefined();
    expect(storyById('')).toBeUndefined();
  });

  it('has unique ids and a consistent point total', () => {
    expect(new Set(STORIES.map((s) => s.id)).size).toBe(STORIES.length);
    expect(TOTAL_STORY_POINTS).toBe(STORIES.reduce((n, s) => n + s.points, 0));
    expect(STORIES.every((s) => s.points > 0)).toBe(true);
  });
});
