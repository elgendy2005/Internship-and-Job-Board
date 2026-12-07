/**
 * Safe external URL validation (CV links, company websites, posting links).
 * Only https URLs to public hostnames are accepted. This blocks javascript:/data: URLs,
 * embedded credentials, and links to localhost or private network addresses.
 */

export const MAX_URL_LENGTH = 2048;

function isPrivateIPv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

function isBlockedIPv6(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (!h.includes(':')) return false;
  return (
    h === '::' ||
    h === '::1' ||
    h.startsWith('fc') ||
    h.startsWith('fd') ||
    h.startsWith('fe80') ||
    h.startsWith('::ffff:')
  );
}

export type UrlCheck = { ok: true; url: string } | { ok: false; reason: string };

export function checkSafeHttpsUrl(input: string): UrlCheck {
  const value = input.trim();
  if (!value) return { ok: false, reason: 'Enter a link.' };
  if (value.length > MAX_URL_LENGTH) return { ok: false, reason: 'The link is too long.' };

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: 'Enter a valid link starting with https://' };
  }
  if (url.protocol !== 'https:') return { ok: false, reason: 'Only secure https:// links are accepted.' };
  if (url.username || url.password) return { ok: false, reason: 'Links must not contain a username or password.' };

  const host = url.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, reason: 'Links to local or internal addresses are not allowed.' };
  }
  if (isPrivateIPv4(host) || isBlockedIPv6(host)) {
    return { ok: false, reason: 'Links to private network addresses are not allowed.' };
  }
  if (!host.includes('.') && !host.includes(':')) {
    return { ok: false, reason: 'Enter a link with a full domain name.' };
  }
  return { ok: true, url: url.toString() };
}

export function isSafeHttpsUrl(input: string): boolean {
  return checkSafeHttpsUrl(input).ok;
}
