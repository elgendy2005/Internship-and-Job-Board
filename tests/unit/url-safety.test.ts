import { describe, expect, it } from 'vitest';
import { checkSafeHttpsUrl, isSafeHttpsUrl } from '@ijb/shared';

describe('safe CV / external URL validation (IJB-19)', () => {
  it.each([
    'https://drive.google.com/file/d/abc123/view',
    'https://www.linkedin.com/in/example',
    'https://example.com/cv.pdf?download=1',
  ])('accepts %s', (url) => expect(isSafeHttpsUrl(url)).toBe(true));

  it.each([
    ['http://example.com/cv.pdf', /https/],
    ['javascript:alert(1)', /https/],
    ['data:text/html;base64,PHNjcmlwdD4=', /https/],
    ['https://user:pass@example.com/cv', /username/],
    ['https://localhost/cv', /local/],
    ['https://127.0.0.1/cv', /private/],
    ['https://10.0.0.5/cv', /private/],
    ['https://192.168.1.10/cv', /private/],
    ['https://169.254.169.254/latest/meta-data', /private/],
    ['https://[::1]/cv', /private/],
    ['https://intranet/cv', /full domain/],
    ['not a url', /valid link/],
    ['', /Enter a link/],
  ])('rejects %s', (url, reason) => {
    const r = checkSafeHttpsUrl(url);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(reason);
  });

  it('rejects overly long links', () => {
    expect(isSafeHttpsUrl(`https://example.com/${'a'.repeat(2100)}`)).toBe(false);
  });
});
