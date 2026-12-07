import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from '../../api/src/http/csv';
import { safeCallbackPath } from '../../api/src/http/session';

describe('safeCallbackPath (open-redirect protection after sign-in)', () => {
  it.each([
    ['/student/applications?status=OFFER', '/student/applications?status=OFFER'],
    ['/internships/abc#apply', '/internships/abc#apply'],
    ['/owner', '/owner'],
  ])('keeps the same-origin path %s', (input, expected) => {
    expect(safeCallbackPath(input)).toBe(expected);
  });

  it.each([
    ['an absolute URL', 'https://evil.example/'],
    ['a protocol-relative URL', '//evil.example/path'],
    ['a backslash trick', '/\\evil.example'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['an API route', '/api/auth/signout'],
    ['a raw newline', '/ok\nSet-Cookie: x=1'],
    ['a relative path', 'relative/path'],
    ['an empty string', ''],
    ['a non-string', 42],
  ])('falls back to /dashboard for %s', (_label, input) => {
    expect(safeCallbackPath(input)).toBe('/dashboard');
  });
});

describe('CSV export cells', () => {
  it('neutralises spreadsheet formulas', () => {
    for (const s of ['=1+1', '+1', '-1', '@SUM(A1)', '\t=1', '\r=1']) expect(csvCell(s).startsWith(`"'`)).toBe(true);
  });

  it('quotes and escapes every cell', () => {
    expect(csvCell('He said "hi", then left')).toBe('"He said ""hi"", then left"');
    expect(csvCell(null)).toBe('""');
    expect(toCsv(['a', 'b'], [[1, 'x']])).toBe('"a","b"\r\n"1","x"\r\n');
  });
});
