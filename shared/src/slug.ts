
/**
 * Turn a name into a URL-friendly slug.
 * By default only a-z and 0-9 are kept (safe for download file names).
 * With `keepArabic: true`, Arabic letters and Arabic-Indic digits are kept too,
 * so a company called "شركة النيل" gets "شركة-النيل" instead of an empty slug.
 */
export function slugify(input: string, maxLength = 60, options: { keepArabic?: boolean } = {}): string {
  const notAllowed = options.keepArabic ? /[^a-z0-9ء-ي٠-٩]+/g : /[^a-z0-9]+/g;
  return input
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(notAllowed, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}


/** Escape user input before using it inside a RegExp (e.g. a MongoDB $regex search). */
export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
