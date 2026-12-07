import { describe, expect, it } from 'vitest';
import {
  endOfDayInZone,
  isApplicationWindowOpen,
  isValidDateString,
  postingDeadlineError,
  todayInZone,
  zonedWallTimeToUtc,
} from '@ijb/shared';

const CAIRO = 'Africa/Cairo';

// IJB-7 and IJB-21
describe('deadline rules', () => {
  it('validates calendar dates strictly', () => {
    expect(isValidDateString('2026-12-31')).toBe(true);
    expect(isValidDateString('2026-02-30')).toBe(false);
    expect(isValidDateString('2026-2-3')).toBe(false);
    expect(isValidDateString('not-a-date')).toBe(false);
  });

  it('computes the end of the deadline day in the platform timezone (Cairo winter, UTC+2)', () => {
    expect(endOfDayInZone('2027-01-15', CAIRO).toISOString()).toBe('2027-01-15T21:59:59.999Z');
  });

  it('handles daylight saving time (Cairo summer, UTC+3)', () => {
    expect(endOfDayInZone('2027-07-15', CAIRO).toISOString()).toBe('2027-07-15T20:59:59.999Z');
  });

  it('round-trips wall time in UTC', () => {
    expect(zonedWallTimeToUtc(2027, 3, 1, 12, 0, 0, 0, 'UTC').toISOString()).toBe('2027-03-01T12:00:00.000Z');
  });

  it("uses the platform timezone for 'today', not the server's", () => {
    // 23:30 UTC on Dec 31 is already Jan 1 in Cairo.
    expect(todayInZone(new Date('2026-12-31T23:30:00Z'), CAIRO)).toBe('2027-01-01');
  });

  describe('IJB-7: posting deadline must be in the future', () => {
    const now = new Date('2026-12-07T10:00:00Z');
    it('rejects today', () => expect(postingDeadlineError('2026-12-07', now, CAIRO)).toMatch(/future/));
    it('rejects the past', () => expect(postingDeadlineError('2026-11-01', now, CAIRO)).toMatch(/future/));
    it('accepts tomorrow', () => expect(postingDeadlineError('2026-12-08', now, CAIRO)).toBeNull());
    it('rejects invalid dates', () => expect(postingDeadlineError('2026-13-01', now, CAIRO)).toMatch(/valid/));
  });

  describe('IJB-21: applications accepted through the end of the deadline day', () => {
    const deadlineAt = endOfDayInZone('2027-01-15', CAIRO);
    it('is open on the morning of the deadline day', () =>
      expect(isApplicationWindowOpen(deadlineAt, new Date('2027-01-15T07:00:00Z'))).toBe(true));
    it('is open at 23:59:59 local time', () =>
      expect(isApplicationWindowOpen(deadlineAt, new Date('2027-01-15T21:59:59.000Z'))).toBe(true));
    it('is closed one millisecond after the day ends', () =>
      expect(isApplicationWindowOpen(deadlineAt, new Date('2027-01-15T22:00:00.000Z'))).toBe(false));
    it('is closed the next day', () =>
      expect(isApplicationWindowOpen(deadlineAt, new Date('2027-01-16T09:00:00Z'))).toBe(false));
  });
});
