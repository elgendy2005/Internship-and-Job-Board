import type { ChangelogImageView } from '@ijb/shared';

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** The file name a download gets, e.g. IJB-5-google-oauth-after.png. */
export function fileNameFor(image: Pick<ChangelogImageView, 'downloadName' | 'mime'>): string {
  return `${image.downloadName}.${EXT[image.mime] ?? 'png'}`;
}

/** Public URL of a published image: committed files are static; uploads are served by the API only while published. */
export function imageSrc(img: Pick<ChangelogImageView, 'key' | 'origin'>): string {
  return img.origin === 'public' ? `/${img.key}` : `/api/journey/media/${img.key}`;
}

export function downloadHref(slug: string, imageId: string) {
  return `/api/journey/download/image/${slug}/${imageId}`;
}

/** Pair before/after images. A pair is: same pairId, or the first "before" with the first "after"/"final". */
export function comparisonPairs(images: ChangelogImageView[]) {
  const pairs: { id: string; before: ChangelogImageView; after: ChangelogImageView }[] = [];
  const used = new Set<string>();
  const byPair = new Map<string, ChangelogImageView[]>();
  for (const img of images) if (img.pairId) byPair.set(img.pairId, [...(byPair.get(img.pairId) ?? []), img]);
  for (const [id, list] of byPair) {
    const before = list.find((i) => i.type === 'before');
    const after = list.find((i) => i.type === 'after' || i.type === 'final' || i.type === 'improved');
    if (before && after) {
      pairs.push({ id, before, after });
      used.add(before.id);
      used.add(after.id);
    }
  }
  return { pairs, rest: images.filter((i) => !used.has(i.id)) };
}
