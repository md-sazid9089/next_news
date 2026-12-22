import { unstable_cache } from 'next/cache';

/**
 * Longest lifetime of any page that calls `expireAt` (the sitemap's `revalidate`). Newsroom writes expire pages at
 * once, so these lifetimes are only a safety net and the exact timing of scheduled changes comes from `expireAt`.
 */
const LONGEST_TTL_SECONDS = 3600;

/**
 * Scheduled changes (a story going live, a breaking banner or campaign starting or ending) happen with no admin write
 * to invalidate the cache, so a page rendered shortly before one is cached only until that moment: `unstable_cache`
 * with a `revalidate` shortens the cache lifetime of the page being rendered. The first request after the change
 * refreshes the page instead of it waiting out the full lifetime.
 */
export async function expireAt(time: number | undefined) {
  const seconds = time ? Math.ceil((time - Date.now()) / 1000) : Infinity;
  if (seconds >= LONGEST_TTL_SECONDS) return;
  await unstable_cache(async () => time, ['tnn-next-go-live', String(time)], { revalidate: Math.max(1, seconds) })();
}
