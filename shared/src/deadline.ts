/**
 * IJB-7 / IJB-21 - Deadline rules with explicit, consistent timezone handling.
 *
 * A deadline is stored as a calendar date (YYYY-MM-DD) plus `deadlineAt`, the exact
 * instant the deadline day ends (23:59:59.999) in the platform timezone. Applications are
 * accepted while `now <= deadlineAt`, so the whole deadline day is included.
 * All checks take `now` as a parameter so tests can use a fixed clock.
 */

export const DEFAULT_TIMEZONE = 'Africa/Cairo';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function partsInZone(instant: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const out: Record<string, number> = {};
  for (const p of fmt.formatToParts(instant)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: out.year!,
    month: out.month!,
    day: out.day!,
    hour: out.hour!,
    minute: out.minute!,
    second: out.second!,
  };
}

/** Offset (ms) of `timeZone` from UTC at `instant`; positive east of Greenwich. */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const p = partsInZone(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;
  return asUtc - truncated;
}

/** Convert a wall-clock time in `timeZone` to the UTC instant. DST-safe (two-pass). */
export function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timeZone: string,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const offset1 = zoneOffsetMs(new Date(guess), timeZone);
  let result = guess - offset1;
  const offset2 = zoneOffsetMs(new Date(result), timeZone);
  if (offset2 !== offset1) result = guess - offset2;
  return new Date(result);
}

export function isValidDateString(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The instant the given calendar day ends in `timeZone` (23:59:59.999 local). */
export function endOfDayInZone(date: string, timeZone: string): Date {
  if (!isValidDateString(date)) throw new RangeError(`Invalid date: ${date}`);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return zonedWallTimeToUtc(y, m, d, 23, 59, 59, 999, timeZone);
}

/** Today's calendar date (YYYY-MM-DD) in `timeZone`. */
export function todayInZone(now: Date, timeZone: string): string {
  const p = partsInZone(now, timeZone);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/**
 * IJB-7: a posting's deadline must be a real date strictly after today (platform timezone).
 * Returns an error message, or null when valid.
 */
export function postingDeadlineError(deadlineDate: string, now: Date, timeZone: string): string | null {
  if (!isValidDateString(deadlineDate)) return 'Enter a valid deadline date.';
  const today = todayInZone(now, timeZone);
  if (deadlineDate <= today) return 'The application deadline must be a future date (after today).';
  return null;
}

/** IJB-21: applications are open until the end of the deadline day, inclusive. */
export function isApplicationWindowOpen(deadlineAt: Date, now: Date): boolean {
  return now.getTime() <= deadlineAt.getTime();
}

/** Whole days left until the deadline day ends (0 on the deadline day itself). */
export function daysUntilDeadline(deadlineAt: Date, now: Date): number {
  const diff = deadlineAt.getTime() - now.getTime();
  if (diff < 0) return -1;
  return Math.floor(diff / 86_400_000);
}
