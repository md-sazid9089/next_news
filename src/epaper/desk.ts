/**
 * The edition builder (server only). Pages hold article ids and are laid out from the current stories; publishing freezes
 * a copy with its PDF, so later corrections or withdrawals never alter an edition that readers already have.
 */
import { createHash } from 'node:crypto';
import { AdminServiceError } from '@/admin/data/contract';
import type { Lang } from '@/admin/types';
import { divisions } from '@/data/regions';
import { districtLabel } from '@/i18n/content';
import { isDay } from '@/lib/archive';
import { articleHref, sectionLabel } from '@/lib/articles';
import { getContent } from '@/lib/content';
import { formatDate, dayDate } from '@/lib/edition';
import { audit } from '@/staff/audit';
import { one, q, tx, txOne } from '@/staff/db';
import type { Article } from '@/types/article';
import { measureFor } from './fonts';
import { createLayout } from './layout';
import { PAGE_COUNT, PAGE_ROOM, autofill, pageFor, validPages, type Pickable } from './pages';
import { renderPdf } from './pdf';
import { loadPictures } from './pictures';
import { cleanText, paragraphsOf } from './text';
import type { Candidate, EditionData, EditionStatus, EditionSummary, EditionView, PageCheck, PageLayout, PaperStory } from './types';

interface Row {
  id: string; date: string; lang: Lang; status: EditionStatus; pages: string[][]; reviewed: Record<string, string>; version: number; revision: number;
  publish_at: Date | null; published_at: Date | null; snapshot: EditionData | null;
}
const COLUMNS = 'id, edition_date::text AS date, lang, status, pages, reviewed, version, revision, publish_at, published_at, snapshot';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const NO_PICTURE = '/branding/header-banner-poster.webp';

const invalid = (text = 'That request is not valid.') => new AdminServiceError(text, 'validation');
const stale = () => new AdminServiceError('This edition was changed somewhere else. It has been reloaded; check the page and try again.', 'conflict');
const iso = (d: Date | null) => (d ? new Date(d).toISOString() : undefined);
const hash = (value: unknown) => createHash('sha1').update(JSON.stringify(value)).digest('base64url').slice(0, 16);

/** Field by field: the database returns object keys in its own order. */
const storiesHash = (list: PaperStory[]) => hash(list.map((s) => [s.id, s.section, s.headline, s.excerpt, s.paragraphs, s.image?.src ?? '', s.image?.position ?? '', s.href]));

const districtNames = Object.values(divisions).flat().filter((d) => d !== 'Dhaka');
const districtPattern: Record<Lang, RegExp> = {
  en: new RegExp(`\\b(${districtNames.join('|')})\\b`),
  // Bangla adds case endings to the name, so only its start is matched.
  bn: new RegExp(`(^|[\\s(‘“])(${districtNames.map((d) => districtLabel(d, 'bn')).join('|')})`),
};

function paragraphs(a: Article): string[] {
  return a.bodyHtml ? paragraphsOf(a.bodyHtml) : a.body.map(cleanText).filter(Boolean);
}

function pickable(a: Article, lang: Lang): Pickable {
  const district = a.region ? !['Dhaka', 'ঢাকা'].includes(a.region.district) : a.subcategory !== 'world' && districtPattern[lang].test(`${a.headline} ${a.summary}`.normalize('NFC'));
  return { id: a.id, category: a.category, publishedAt: a.publishedAt, district, hasText: paragraphs(a).length > 0 };
}

const toStory = (a: Article): PaperStory => ({
  id: a.id, section: sectionLabel(a), headline: cleanText(a.headline), excerpt: cleanText(a.summary), paragraphs: paragraphs(a), href: articleHref(a),
  ...(a.image?.src && a.image.src !== NO_PICTURE ? { image: { src: a.image.src, ...(a.image.position ? { position: a.image.position } : {}) } } : {}),
});

const layouts: Partial<Record<Lang, ReturnType<typeof createLayout>>> = {};
const pageCache = new Map<string, { layout: PageLayout; checks: PageCheck[] }>();
function layoutPage(lang: Lang, page: number, stories: PaperStory[], key: string) {
  const id = `${lang}:${page}:${key}`;
  let done = pageCache.get(id);
  if (!done) {
    // The word widths and line breaks it remembers are dropped with it now and then.
    if (pageCache.size > 200) { pageCache.clear(); delete layouts.en; delete layouts.bn; }
    done = (layouts[lang] ??= createLayout(measureFor(lang), lang))(page, stories);
    pageCache.set(id, done);
  }
  return done;
}

async function view(row: Row): Promise<EditionView> {
  const content = await getContent(row.lang);
  const current = new Map(content.articles.map((a) => [a.id, a]));
  const stories: Record<string, PaperStory> = {};
  const layoutsOut: PageLayout[] = [];
  const checks: PageCheck[][] = [];
  const hashes = row.pages.map((ids, page) => {
    const missing: PageCheck[] = [];
    const list = ids.flatMap((id): PaperStory[] => {
      const article = current.get(id);
      if (article) return [toStory(article)];
      const frozen = row.snapshot?.stories[id];
      missing.push({ level: 'blocker', text: frozen ? `“${frozen.headline}” is no longer published. Replace it.` : 'A story on this page is no longer published. Remove or replace it.' });
      return frozen ? [frozen] : [{ id, section: '', headline: row.lang === 'bn' ? 'সংবাদটি আর প্রকাশিত নেই' : 'This story is no longer published', excerpt: '', paragraphs: [], href: '/' }];
    });
    for (const s of list) stories[s.id] = s;
    const key = storiesHash(list);
    const { layout, checks: found } = layoutPage(row.lang, page, list, key);
    layoutsOut.push(layout);
    checks.push([...missing, ...found]);
    return key;
  });
  const live = Boolean(row.snapshot) && (row.status === 'published' || (row.status === 'scheduled' && row.publish_at !== null && new Date(row.publish_at).getTime() <= Date.now()));
  const frozen = row.snapshot?.pages.map((p) => storiesHash(p.stories.map((s) => row.snapshot!.stories[s.id]!)));
  return {
    id: row.id, date: row.date, lang: row.lang, version: row.version, revision: row.revision,
    status: live ? 'published' : row.status, live, changed: live && frozen!.some((h, i) => h !== hashes[i]),
    publishAt: live ? undefined : iso(row.publish_at), publishedAt: iso(row.published_at),
    ids: row.pages, reviewed: hashes.map((h, i) => row.reviewed[i] === h), checks, pages: layoutsOut, stories,
  };
}

const pageHash = async (row: Row, page: number) => {
  const content = await getContent(row.lang);
  return storiesHash(content.pick(row.pages[page]!).map(toStory));
};

async function load(id: unknown): Promise<Row> {
  if (typeof id !== 'string' || !UUID.test(id)) throw invalid();
  const row = await one<Row>(`SELECT ${COLUMNS} FROM epaper.editions WHERE id = $1`, [id]);
  if (!row) throw new AdminServiceError('That edition no longer exists.', 'not-found');
  return row;
}

async function loadAt(id: unknown, version: unknown): Promise<Row> {
  const row = await load(id);
  if (row.version !== version) throw stale();
  return row;
}

const isLive = (row: Row) => row.status === 'published' || (row.status === 'scheduled' && row.publish_at !== null && new Date(row.publish_at).getTime() <= Date.now());

/** A change to the pages. Readers of a live edition keep what they have; a waiting schedule is cancelled. */
async function setPages(row: Row, pages: string[][], actorId: string | null): Promise<EditionView> {
  const reviewed = Object.fromEntries(Object.entries(row.reviewed).filter(([i]) => JSON.stringify(pages[Number(i)]) === JSON.stringify(row.pages[Number(i)])));
  const live = isLive(row);
  const saved = await one<Row>(
    `UPDATE epaper.editions SET pages = $3::jsonb, reviewed = $4::jsonb, version = version + 1, updated_at = now(), updated_by = $5,
       status = $6, published_at = CASE WHEN $6 = 'published' THEN coalesce(published_at, publish_at) ELSE published_at END, publish_at = NULL
     WHERE id = $1 AND version = $2 RETURNING ${COLUMNS}`,
    [row.id, row.version, JSON.stringify(pages), JSON.stringify(reviewed), actorId, live ? 'published' : 'draft'],
  );
  if (!saved) throw stale();
  return view(saved);
}

const isLang = (v: unknown): v is Lang => v === 'en' || v === 'bn';

async function automatic(lang: Lang, date: string, id?: string): Promise<string[][]> {
  const content = await getContent(lang);
  const near = await q<{ pages: string[][] }>(
    `SELECT pages FROM epaper.editions WHERE lang = $1 AND edition_date BETWEEN $2::date - 7 AND $2::date + 7 AND ($3::uuid IS NULL OR id <> $3)`, [lang, date, id ?? null]);
  return autofill(content.articles.map((a) => pickable(a, lang)), date, { lead: content.home.lead?.id, used: new Set(near.flatMap((r) => r.pages.flat())) });
}

type Handler = (args: unknown[], actorId: string | null) => Promise<{ result: unknown; publicChange?: boolean }>;

const HANDLERS = {
  async listEditions([lang]) {
    if (!isLang(lang)) throw invalid();
    const rows = await q<{ id: string; date: string; status: EditionStatus; stories: number; revision: number; publish_at: Date | null }>(
      `SELECT id, edition_date::text AS date, CASE WHEN status = 'scheduled' AND publish_at <= now() THEN 'published' ELSE status END AS status, revision, publish_at,
         (SELECT coalesce(sum(jsonb_array_length(p)), 0)::int FROM jsonb_array_elements(pages) p) AS stories
       FROM epaper.editions WHERE lang = $1 ORDER BY edition_date DESC LIMIT 1000`, [lang]);
    return { result: rows.map((r): EditionSummary => ({ id: r.id, date: r.date, lang, status: r.status, stories: r.stories, revision: r.revision, publishAt: r.status === 'scheduled' ? iso(r.publish_at) : undefined })) };
  },

  async getEdition([id]) {
    return { result: await view(await load(id)) };
  },

  async createEdition([lang, date], actorId) {
    if (!isLang(lang) || typeof date !== 'string' || !isDay(date)) throw invalid('Choose a date for the edition.');
    const pages = await automatic(lang, date);
    const row = await one<Row>(
      `INSERT INTO epaper.editions (edition_date, lang, pages, created_by, updated_by) VALUES ($1::date, $2, $3::jsonb, $4, $4) ON CONFLICT (edition_date, lang) DO NOTHING RETURNING ${COLUMNS}`,
      [date, lang, JSON.stringify(pages), actorId]);
    if (!row) throw new AdminServiceError(`There is already an edition for ${formatDate(dayDate(date).toISOString())} in this language.`, 'conflict');
    await audit({ type: 'epaper.changed', actorId, outcome: 'success', metadata: { status: 'created', resource: `${date} ${lang}` } });
    return { result: await view(row) };
  },

  /** Replaces, reorders, adds or removes stories: the browser sends the page, the server checks every story. */
  async setEditionPage([id, version, page, ids], actorId) {
    const row = await loadAt(id, version);
    if (!Number.isInteger(page) || (page as number) < 0 || (page as number) >= PAGE_COUNT || !Array.isArray(ids)) throw invalid();
    const pages = row.pages.map((p, i) => (i === page ? (ids as string[]) : p));
    if (ids.length > PAGE_ROOM[page as number]!) throw invalid(`This page has room for ${PAGE_ROOM[page as number]} stories.`);
    if (!validPages(pages)) throw invalid('A story can appear only once in an edition.');
    const content = await getContent(row.lang);
    const known = new Set([...content.articles.map((a) => a.id), ...row.pages[page as number]!]);
    if (!(ids as string[]).every((x) => known.has(x))) throw invalid('That story is not published in this language.');
    return { result: await setPages(row, pages, actorId) };
  },

  async autofillEdition([id, version], actorId) {
    const row = await loadAt(id, version);
    return { result: await setPages(row, await automatic(row.lang, row.date, row.id), actorId) };
  },

  async editionCandidates([id, page, query]) {
    const row = await load(id);
    if (!Number.isInteger(page) || (page as number) < 0 || (page as number) >= PAGE_COUNT) throw invalid();
    const placed = new Set(row.pages.flat());
    const words = (typeof query === 'string' ? query.slice(0, 100) : '').normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean);
    const content = await getContent(row.lang);
    const list = content.latest()
      .filter((a) => !placed.has(a.id) && words.every((w) => `${a.headline} ${a.prefix ?? ''}`.normalize('NFC').toLowerCase().includes(w)))
      .map((a): Candidate => ({ id: a.id, headline: a.headline, section: sectionLabel(a), image: a.image.src === NO_PICTURE ? undefined : a.image.src, publishedAt: a.publishedAt, match: page === 0 || pageFor(pickable(a, row.lang)) === page }));
    // Stories of the page's own section first, then newest first.
    return { result: [...list.filter((c) => c.match), ...list.filter((c) => !c.match)].slice(0, 40) };
  },

  async reviewEditionPage([id, version, page, done], actorId) {
    const row = await loadAt(id, version);
    if (!Number.isInteger(page) || (page as number) < 0 || (page as number) >= PAGE_COUNT || typeof done !== 'boolean') throw invalid();
    const reviewed = { ...row.reviewed };
    if (done) {
      if ((await view(row)).checks[page as number]!.some((c) => c.level === 'blocker')) throw invalid('Fix the problems on this page before marking it as reviewed.');
      reviewed[page as number] = await pageHash(row, page as number);
    } else delete reviewed[page as number];
    const saved = await one<Row>(`UPDATE epaper.editions SET reviewed = $3::jsonb, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1 AND version = $2 RETURNING ${COLUMNS}`,
      [row.id, row.version, JSON.stringify(reviewed), actorId]);
    if (!saved) throw stale();
    return { result: await view(saved) };
  },

  async publishEdition([id, version, at], actorId) {
    const row = await loadAt(id, version);
    const when = at === undefined || at === null ? null : typeof at === 'string' ? Date.parse(at) : NaN;
    if (when !== null && !(when > Date.now())) throw invalid('Choose a time in the future.');
    if (when !== null && isLive(row)) throw invalid('This edition is already published. Publish the update now instead.');
    const now = await view(row);
    const open = now.reviewed.filter((r) => !r).length;
    if (open) throw invalid(`Review all eight pages first. ${open} ${open === 1 ? 'page is' : 'pages are'} left.`);
    if (now.checks.some((c) => c.some((x) => x.level === 'blocker'))) throw invalid('Some pages still have problems to fix.');
    const data: EditionData = { pages: now.pages, stories: now.stories };
    const pdf = await renderPdf({ ...data, date: row.date, lang: row.lang, images: await loadPictures(data) });
    const status: EditionStatus = when === null ? 'published' : 'scheduled';
    const saved = await tx(async (client) => {
      const updated = await txOne<Row>(client,
        `UPDATE epaper.editions SET status = $3, snapshot = $4::jsonb, image_srcs = $5::text[], revision = revision + 1, version = version + 1, updated_at = now(), updated_by = $6,
           publish_at = $7::timestamptz, published_at = CASE WHEN $3 = 'published' THEN coalesce(published_at, publish_at, now()) ELSE published_at END
         WHERE id = $1 AND version = $2 RETURNING ${COLUMNS}`,
        [row.id, row.version, status, JSON.stringify(data), Object.values(data.stories).flatMap((s) => (s.image ? [s.image.src] : [])), actorId, when === null ? null : new Date(when).toISOString()]);
      if (!updated) throw stale();
      await client.query(`INSERT INTO epaper.pdfs (edition_id, revision, bytes) VALUES ($1, $2, $3::bytea)
        ON CONFLICT (edition_id) DO UPDATE SET revision = excluded.revision, bytes = excluded.bytes, created_at = now()`, [updated.id, updated.revision, new Uint8Array(pdf)]);
      await audit({ type: 'epaper.changed', actorId, outcome: 'success', metadata: { status, resource: `${row.date} ${row.lang}`, count: updated.revision } }, client);
      return updated;
    });
    // A schedule changes nothing for readers yet, but cached pages must learn when to refresh.
    return { result: await view(saved), publicChange: true };
  },

  async withdrawEdition([id, version], actorId) {
    const row = await loadAt(id, version);
    if (row.status !== 'published' && row.status !== 'scheduled') throw invalid('This edition is not published.');
    const live = isLive(row);
    const saved = await one<Row>(`UPDATE epaper.editions SET status = $3, publish_at = NULL, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1 AND version = $2 RETURNING ${COLUMNS}`,
      [row.id, row.version, live ? 'withdrawn' : 'draft', actorId]);
    if (!saved) throw stale();
    await audit({ type: 'epaper.changed', actorId, outcome: 'success', metadata: { status: live ? 'withdrawn' : 'unscheduled', resource: `${row.date} ${row.lang}` } });
    return { result: await view(saved), publicChange: true };
  },

  /** Only a draft that readers never saw can be deleted. */
  async deleteEdition([id, version], actorId) {
    const row = await loadAt(id, version);
    const gone = await one(`DELETE FROM epaper.editions WHERE id = $1 AND version = $2 AND published_at IS NULL AND status = 'draft' RETURNING id`, [row.id, row.version]);
    if (!gone) throw invalid('Published editions are kept. Withdraw the edition instead.');
    await audit({ type: 'epaper.changed', actorId, outcome: 'success', metadata: { status: 'deleted', resource: `${row.date} ${row.lang}` } });
    return { result: true };
  },
} satisfies Record<string, Handler>;

export type EditionMethod = keyof typeof HANDLERS;
export const isEditionMethod = (method: unknown): method is EditionMethod => typeof method === 'string' && Object.hasOwn(HANDLERS, method);
export const runEdition = (method: EditionMethod, args: unknown[], actorId: string | null) => (HANDLERS[method] as Handler)(args, actorId);

/** After a story was withdrawn or deleted: editions still waiting for their time go back to draft if they contain it. */
export async function holdBackEditions(): Promise<void> {
  const waiting = await q<{ id: string; lang: Lang; pages: string[][] }>(`SELECT id, lang, pages FROM epaper.editions WHERE status = 'scheduled' AND publish_at > now()`);
  for (const row of waiting) {
    const live = new Set((await getContent(row.lang)).articles.map((a) => a.id));
    if (row.pages.flat().every((id) => live.has(id))) continue;
    await q(`UPDATE epaper.editions SET status = 'draft', publish_at = NULL, version = version + 1, updated_at = now() WHERE id = $1 AND status = 'scheduled'`, [row.id]);
    await audit({ type: 'epaper.changed', outcome: 'info', metadata: { status: 'held', reason: 'story-withdrawn', resource: row.lang } });
  }
}

