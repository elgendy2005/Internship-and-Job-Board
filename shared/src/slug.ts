export function slugify(input: string, maxLength = 60): string {
  return input
    .normalize('NFKD')
    .replace(/\p{M}/gu, '') // strip combining diacritics left by NFKD
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}

/** Escape user input before using it inside a RegExp (e.g. a MongoDB $regex search). */
export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
