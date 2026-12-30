/** What readers see of the e-paper (server only): published editions, read from their frozen copy. */
import { cache } from 'react';
import { hasDatabase } from '@/cms/client';
import type { Locale } from '@/i18n/config';
import { expireAt } from '@/lib/pageTtl';
import { one, q } from '@/staff/db';
import type { EditionData, PageLayout, PaperStory } from './types';

/** A scheduled edition goes live by the clock, with no job to run. */
export const LIVE = `snapshot IS NOT NULL AND (status = 'published' OR (status = 'scheduled' AND publish_at <= now()))`;

export interface LiveEdition { id: string; date: string; revision: number }

/** Every live edition in this language, newest first. */
export const liveEditions = cache(async (locale: Locale): Promise<LiveEdition[]> => {
  if (!hasDatabase()) return [];
  const [rows, next] = await Promise.all([
    q<LiveEdition>(`SELECT id, edition_date::text AS date, revision FROM epaper.editions WHERE lang = $1 AND ${LIVE} ORDER BY edition_date DESC`, [locale]),
    one<{ at: Date | null }>(`SELECT min(publish_at) AS at FROM epaper.editions WHERE lang = $1 AND status = 'scheduled' AND publish_at > now()`, [locale]),
  ]);
  await expireAt(next?.at ? new Date(next.at).getTime() : undefined);
  return rows;
});

const kept = new Map<string, Promise<unknown>>();
/** A revision never changes, so the last few are kept in memory instead of being read from the database again. */
function keep<T>(key: string, max: number, load: () => Promise<T>): Promise<T> {
  let entry = kept.get(key) as Promise<T> | undefined;
  if (!entry) {
    entry = load();
    entry.catch(() => kept.delete(key));
    kept.set(key, entry);
    const same = [...kept.keys()].filter((k) => k[0] === key[0]);
    if (same.length > max) kept.delete(same[0]!);
  }
  return entry;
}

export const editionData = (edition: LiveEdition): Promise<EditionData> =>
  keep(`d:${edition.id}:${edition.revision}`, 6, async () => {
    const row = await one<{ snapshot: EditionData }>('SELECT snapshot FROM epaper.editions WHERE id = $1', [edition.id]);
    if (!row?.snapshot) throw new Error('edition not found');
    return row.snapshot;
  });

export const editionPdf = (edition: LiveEdition): Promise<Uint8Array | null> =>
  keep(`p:${edition.id}:${edition.revision}`, 3, async () => {
    const row = await one<{ content: string }>(`SELECT encode(bytes, 'base64') AS content FROM epaper.pdfs WHERE edition_id = $1`, [edition.id]);
    return row ? new Uint8Array(Buffer.from(row.content, 'base64')) : null;
  });

export async function liveEdition(locale: Locale, date: string): Promise<LiveEdition | null> {
  if (!hasDatabase()) return null;
  return one<LiveEdition>(`SELECT id, edition_date::text AS date, revision FROM epaper.editions WHERE lang = $1 AND edition_date = $2::date AND ${LIVE}`, [locale, date]);
}

export type CoverStory = Pick<PaperStory, 'id' | 'headline' | 'excerpt' | 'image'>;
export interface Cover { date: string; page: PageLayout; stories: Record<string, CoverStory> }

/** Front pages of these editions without the story text. */
export async function covers(editions: LiveEdition[]): Promise<Cover[]> {
  if (!editions.length) return [];
  const rows = await q<Cover>(
    `SELECT edition_date::text AS date, snapshot->'pages'->0 AS page,
       (SELECT coalesce(jsonb_object_agg(e.key, e.value - 'paragraphs' - 'href' - 'section'), '{}'::jsonb) FROM jsonb_each(snapshot->'stories') e
         WHERE snapshot->'pages'->0->'stories' @> jsonb_build_array(jsonb_build_object('id', e.key))) AS stories
       FROM epaper.editions WHERE id = ANY($1::uuid[]) ORDER BY edition_date DESC`,
    [editions.map((e) => e.id)],
  );
  return rows;
}

/** Whether a live or scheduled edition prints this image, so readers may load it and it cannot be deleted. */
export async function editionUsesImage(marker: string, liveOnly: boolean): Promise<boolean> {
  if (!hasDatabase()) return false;
  const row = await one(`SELECT 1 AS found FROM epaper.editions WHERE ${liveOnly ? LIVE : 'snapshot IS NOT NULL'} AND EXISTS (SELECT 1 FROM unnest(image_srcs) src WHERE starts_with(src, $1)) LIMIT 1`, [marker]);
  return Boolean(row);
}
