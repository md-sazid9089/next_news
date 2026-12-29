import type { MockDatabase } from '@/admin/data/seed';
import { PLACEMENTS } from '@/admin/data/seed';
import type { ActivityEntry, AddedAuthor, AdminArticle, AdminCategory, AdminTag, Campaign, HomepageConfig, MediaAsset, SiteSettings } from '@/admin/types';
import { getCms, txReq, withWriteLock } from './client';

/**
 * Maps the newsroom database shape onto the `records` collection. Callers load a
 * snapshot, mutate it, then persist only the records that changed.
 */
const LISTS = {
  article: 'articles',
  media: 'media',
  category: 'categories',
  tag: 'tags',
  campaign: 'campaigns',
  activity: 'activity',
  author: 'authors',
} as const;

type ListKind = keyof typeof LISTS;
type Kind = ListKind | 'doc' | 'auth-event' | 'auth-failure' | 'revision' | 'notification';

interface Row {
  key: string;
  kind: Kind;
  position: number;
  data: unknown;
}

const ACTIVITY_LIMIT = 200;

function idOf(kind: ListKind, item: unknown): string {
  const record = item as { id?: string; slug?: string };
  return (kind === 'category' || kind === 'tag' || kind === 'author' ? record.slug : record.id)!;
}

function rowsOf(db: MockDatabase): Row[] {
  const rows: Row[] = [];
  for (const [kind, prop] of Object.entries(LISTS) as [ListKind, (typeof LISTS)[ListKind]][]) {
    (db[prop] as unknown[]).forEach((data, position) => rows.push({ key: `${kind}:${idOf(kind, data)}`, kind, position, data }));
  }
  rows.push({ key: 'doc:homepage', kind: 'doc', position: 0, data: db.homepage });
  rows.push({ key: 'doc:settings', kind: 'doc', position: 0, data: db.settings });
  return rows;
}

/** Serialises each record so later changes can be detected. */
export function snapshot(db: MockDatabase): Map<string, string> {
  return new Map(rowsOf(db).map((r) => [r.key, JSON.stringify(r.data)]));
}

/*
 * Database transfer budget: outside a write transaction, list reads are served from this instance's memory while
 * the `records` table is unchanged. "Unchanged" is checked against the database on every read with one tiny query
 * (row count and newest `updated_at`), so a publish on any instance is seen at once; only the full rows are skipped.
 * Writes always read fresh inside their transaction.
 *
 * Kept on `globalThis` because the build gives pages and API routes their own copy of this module: a write in the
 * newsroom API must also reset what the public pages remember.
 */
type CachedRows = { key: string; data: unknown }[];
interface RecordsCache {
  rows: Map<string, Promise<CachedRows>>;
  stamp: string;
  memo: { at: number; value: Promise<string> } | null;
}
const cache = ((globalThis as unknown as { __tnnRecords?: RecordsCache }).__tnnRecords ??= { rows: new Map(), stamp: '', memo: null });

/** Called by every write, and again once its transaction has committed, so no reader keeps the pre-commit state. */
export function forgetCache() {
  cache.rows.clear();
  cache.memo = null;
}

/** Changes whenever any record is added, changed or removed. */
export async function recordsStamp(): Promise<string> {
  // One check serves the parallel reads of a single request.
  if (cache.memo && Date.now() - cache.memo.at < 250) return cache.memo.value;
  const value = (async () => {
    const cms = await getCms();
    const { sql } = await import('@payloadcms/db-postgres');
    const db = cms.db as unknown as { tables: Record<string, never>; drizzle: { execute: (q: unknown) => Promise<{ rows: { stamp: string }[] }> } };
    const { rows } = await db.drizzle.execute(sql`select count(*) || ':' || coalesce(max(updated_at)::text, '') as stamp from ${db.tables.records}`);
    return rows[0]!.stamp;
  })();
  const memo = { at: Date.now(), value };
  cache.memo = memo;
  value.catch(() => { if (cache.memo === memo) cache.memo = null; });
  return value;
}

async function queryRows(kind: Kind, limit: number): Promise<CachedRows> {
  const cms = await getCms();
  const result = await cms.find({
    collection: 'records', where: { kind: { equals: kind } }, sort: 'position', depth: 0, ...txReq(), limit, pagination: limit > 0,
    select: { key: true, data: true },
  });
  return (result.docs as unknown as CachedRows).map((r) => ({ key: r.key, data: r.data }));
}

/** The cached rows themselves, shared between callers: read-only. Use `findRows` for a copy that may be changed. */
export async function sharedRows(kind: Kind, limit = 0): Promise<CachedRows> {
  const stamp = await recordsStamp();
  if (stamp !== cache.stamp) {
    cache.rows.clear();
    cache.stamp = stamp;
  }
  const cacheKey = `${kind}:${limit}`;
  const hit = cache.rows.get(cacheKey);
  if (hit) return hit;
  const rows = queryRows(kind, limit);
  cache.rows.set(cacheKey, rows);
  rows.catch(() => { if (cache.rows.get(cacheKey) === rows) cache.rows.delete(cacheKey); });
  return rows;
}

export async function findRows(kind: Kind, limit = 0): Promise<CachedRows> {
  if (txReq().req) return queryRows(kind, limit);
  return structuredClone(await sharedRows(kind, limit));
}

/** A `doc:` record for public pages, from the shared cache: read-only. */
export async function sharedDoc<T>(name: string): Promise<T | null> {
  return ((await sharedRows('doc')).find((r) => r.key === `doc:${name}`)?.data as T | undefined) ?? null;
}

export async function readDoc<T>(name: string): Promise<T | null> {
  const cms = await getCms();
  const result = await cms.find({ collection: 'records', where: { key: { equals: `doc:${name}` } }, depth: 0, ...txReq(), limit: 1 });
  return ((result.docs[0] as unknown as Row | undefined)?.data as T) ?? null;
}

export async function writeRow(key: string, kind: string, data: unknown, position = 0): Promise<void> {
  forgetCache();
  const cms = await getCms();
  const existing = await cms.find({ collection: 'records', where: { key: { equals: key } }, depth: 0, ...txReq(), limit: 1 });
  const found = existing.docs[0];
  if (found) await cms.update({ collection: 'records', id: found.id, data: { data: data as Record<string, unknown> }, depth: 0, ...txReq() });
  else await cms.create({ collection: 'records', data: { key, kind, position, data: data as Record<string, unknown> }, depth: 0, ...txReq() });
}

export async function deleteRow(key: string): Promise<void> {
  forgetCache();
  const cms = await getCms();
  await cms.delete({ collection: 'records', where: { key: { equals: key } }, depth: 0, ...txReq() });
}

/** A version whose scheduled time has arrived counts as published. */
export function applySchedule(article: AdminArticle, now = Date.now()): AdminArticle {
  for (const version of Object.values(article.versions)) {
    if (version?.status === 'scheduled' && version.scheduledFor && new Date(version.scheduledFor).getTime() <= now) {
      version.status = 'published';
      version.publishedAt = version.scheduledFor;
      version.scheduledFor = undefined;
    }
  }
  return article;
}

export async function loadDatabase(): Promise<MockDatabase> {
  const [articles, media, categories, tags, campaigns, activity, authors, homepage, settings] = await Promise.all([
    findRows('article'),
    findRows('media'),
    findRows('category'),
    findRows('tag'),
    findRows('campaign'),
    findRows('activity', ACTIVITY_LIMIT),
    findRows('author'),
    readDoc<HomepageConfig>('homepage'),
    readDoc<SiteSettings>('settings'),
  ]);
  if (!homepage || !settings) throw new Error('The database is empty. Run `pnpm db:setup`.');
  const data = <T,>(rows: { data: unknown }[]) => rows.map((r) => r.data as T);
  return {
    articles: data<AdminArticle>(articles).map((a) => applySchedule(a)),
    media: data<MediaAsset>(media),
    categories: data<AdminCategory>(categories),
    tags: data<AdminTag>(tags),
    placements: PLACEMENTS,
    campaigns: data<Campaign>(campaigns),
    activity: data<ActivityEntry>(activity),
    authors: data<AddedAuthor>(authors),
    homepage,
    settings,
  };
}

export async function persist(before: Map<string, string>, db: MockDatabase): Promise<void> {
  const rows = rowsOf(db);
  const keys = new Set(rows.map((r) => r.key));
  for (const row of rows) {
    const previous = before.get(row.key);
    if (previous === JSON.stringify(row.data)) continue;
    // New records sort first when inserted at the head of their list, last otherwise.
    const position = row.position === 0 ? -Date.now() : Date.now();
    await writeRow(row.key, row.kind, row.data, position);
  }
  for (const key of before.keys()) if (!keys.has(key)) await deleteRow(key);
}

export function seedDatabase(db: MockDatabase): Promise<boolean> {
  return withWriteLock(() => seedOnce(db));
}

/**
 * Inserts only into an empty database; existing content is never touched. The whole
 * seed is one transaction (see `withWriteLock`), so it either fully lands or not at all.
 */
async function seedOnce(db: MockDatabase): Promise<boolean> {
  if (await readDoc('settings')) return false;
  const cms = await getCms();
  const rows = [...rowsOf(db), { key: 'doc:homepage-live', kind: 'doc' as const, position: 0, data: db.homepage }];
  const adapter = cms.db as unknown as {
    tables: Record<string, unknown>;
    sessions: Record<string, { db: { insert: (t: unknown) => { values: (v: unknown[]) => Promise<unknown> } } }>;
  };
  const session = adapter.sessions[txReq().req!.transactionID]!;
  // Batched inserts: one round trip per 50 records instead of several per record.
  for (let i = 0; i < rows.length; i += 50) {
    await session.db.insert(adapter.tables.records).values(
      rows.slice(i, i + 50).map((r) => ({ key: r.key, kind: r.kind, position: r.position, data: r.data })),
    );
  }
  return true;
}
