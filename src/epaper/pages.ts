/** The eight fixed pages and the automatic first selection of stories (pure). */
import { addDays, dhakaDay } from '../lib/archive.ts';

export const PAGE_COUNT = 8;
export const PAGE_NAMES = {
  en: ['Front page', 'National', 'Districts', 'Opinion', 'Business', 'Features', 'Culture', 'Sports'],
  bn: ['প্রথম পাতা', 'জাতীয়', 'সারাদেশ', 'মতামত', 'বাণিজ্য', 'ফিচার', 'সংস্কৃতি', 'খেলাধুলা'],
} as const;
export type PageKind = 'front' | 'a' | 'b';
export const PAGE_KINDS: readonly PageKind[] = ['front', 'a', 'b', 'a', 'b', 'a', 'b', 'a'];
/** Most stories a page has room for. */
export const PAGE_ROOM = PAGE_KINDS.map((k) => (k === 'front' ? 6 : 5));

const SECTION_PAGE: Record<string, number> = { opinion: 3, business: 4, 'slow-reads': 5, lifestyle: 5, youth: 5, 'tnn-plus': 5, culture: 6, sports: 7 };

export interface Pickable { id: string; category: string; publishedAt: string; district: boolean; hasText: boolean }

/** The section page a story belongs on: district news on page 3, other news on page 2. */
export const pageFor = (a: Pick<Pickable, 'category' | 'district'>): number => SECTION_PAGE[a.category] ?? (a.district ? 2 : 1);

/** Days of publication an automatic edition draws on, counting back from its date. */
export const AUTO_DAYS = 7;

/**
 * Fills the pages from published stories, newest first and each used once. A page with too few stories stays short; it
 * is never topped up with stories from another section.
 */
export function autofill(stories: readonly Pickable[], date: string, options: { lead?: string; used?: ReadonlySet<string> } = {}): string[][] {
  const from = addDays(date, 1 - AUTO_DAYS);
  const pool = stories
    .filter((a) => a.hasText && !options.used?.has(a.id) && dhakaDay(a.publishedAt) >= from && dhakaDay(a.publishedAt) <= date)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const pages: string[][] = Array.from({ length: PAGE_COUNT }, () => []);
  const placed = new Set<string>();
  const place = (page: number, a: Pickable) => { pages[page]!.push(a.id); placed.add(a.id); };

  const lead = pool.find((a) => a.id === options.lead) ?? pool.find((a) => a.category === 'news') ?? pool[0];
  if (lead) place(0, lead);
  // The front page takes what the section pages can spare first, at most two stories from any one page.
  const left = (page: number) => pool.filter((a) => !placed.has(a.id) && pageFor(a) === page).length;
  for (const spare of [true, false]) {
    for (const a of pool) {
      if (pages[0]!.length >= PAGE_ROOM[0]!) break;
      const page = pageFor(a);
      const taken = pages[0]!.filter((id) => pageFor(pool.find((x) => x.id === id)!) === page).length;
      if (!placed.has(a.id) && taken < 2 && left(page) > (spare ? PAGE_ROOM[page]! : 1)) place(0, a);
    }
  }
  for (const a of pool) {
    const page = pageFor(a);
    if (!placed.has(a.id) && pages[page]!.length < PAGE_ROOM[page]!) place(page, a);
  }
  return pages;
}

/** Eight lists of distinct story ids, each within the page's room and no story used twice in the edition. */
export function validPages(value: unknown): value is string[][] {
  if (!Array.isArray(value) || value.length !== PAGE_COUNT) return false;
  const all = value.flat();
  return value.every((p, i) => Array.isArray(p) && p.length <= PAGE_ROOM[i]! && p.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id)))
    && new Set(all).size === all.length;
}
