import type { AddedAuthor, AdminArticle } from '@/admin/types';

/**
 * What readers can see of one record. A newsroom write only needs to expire the public pages when this changes, so
 * saving drafts, submitting for review, tags, media details and activity never cause pages to be rendered again.
 * Scheduled versions count as visible: cached pages must learn the new go-live time.
 */
export function publicView(key: string, json: string | undefined): string {
  if (json === undefined) return '';
  if (key.startsWith('campaign:') || key === 'doc:settings') return json;
  // A new author is on no story yet; its second spelling, added later, may already be.
  if (key.startsWith('author:')) return (JSON.parse(json) as AddedAuthor).otherName ?? '';
  if (!key.startsWith('article:')) return '';
  const a = JSON.parse(json) as AdminArticle;
  const versions = Object.entries(a.versions).filter(([, v]) => v?.status === 'published' || v?.status === 'scheduled');
  if (!versions.length) return '';
  return JSON.stringify([
    a.type, a.category, a.subcategory, a.authorId, a.prefix, a.image,
    a.breaking?.active ? a.breaking.expiresAt ?? true : false,
    // Both languages share one slug, which may come from a version that is not published itself.
    a.versions.en?.seo.slug, a.versions.bn?.seo.slug,
    versions,
  ]);
}

/** Compares two `snapshot()` maps of the newsroom database. */
export function publicChange(before: Map<string, string>, after: Map<string, string>): boolean {
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(key);
    const b = after.get(key);
    if (a !== b && publicView(key, a) !== publicView(key, b)) return true;
  }
  return false;
}
