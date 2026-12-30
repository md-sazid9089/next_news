/** Newsroom requests beside the main content service: the archive overview, the e-paper and advertising enquiries. */
import { AdminServiceError } from '@/admin/data/contract';
import type { Lang } from '@/admin/types';
import { holdBackEditions, isEditionMethod, runEdition } from '@/epaper/desk';
import { ENQUIRY_STAGES, type AdEnquiry } from '@/lib/adPlacements';
import { countByDay, dhakaDay, isDay } from '@/lib/archive';
import { articleHref, sectionLabel } from '@/lib/articles';
import { getContent } from '@/lib/content';
import { audit } from '@/staff/audit';
import { one, q, tx, txOne } from '@/staff/db';
import { sharedRows } from './store';

export interface ArchiveDay {
  days: Record<string, number>;
  date: string;
  today: string;
  stories: { id: string; headline: string; section: string; summary: string; image: string; publishedAt: string; href: string }[];
}

const invalid = () => new AdminServiceError('That request is not valid.', 'validation');
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const PAGE = 30;

async function archive([lang, date]: unknown[]): Promise<ArchiveDay> {
  if ((lang !== 'en' && lang !== 'bn') || (date !== undefined && (typeof date !== 'string' || !isDay(date)))) throw invalid();
  const list = (await getContent(lang as Lang)).latest();
  const today = dhakaDay(new Date().toISOString());
  const day = (date as string | undefined) ?? today;
  return {
    days: countByDay(list), date: day, today,
    stories: list.filter((a) => dhakaDay(a.publishedAt) === day).map((a) => ({ id: a.id, headline: a.headline, section: sectionLabel(a), summary: a.summary, image: a.image.src, publishedAt: a.publishedAt, href: articleHref(a) })),
  };
}

const FIELDS = 'id, created_at, name, email, phone, subject, message, placement, preferred_dates, lang, stage, note, campaign_id, delivery';

async function enquiries([stage, offset]: unknown[]): Promise<{ items: AdEnquiry[]; more: boolean; fresh: number }> {
  if ((stage !== 'all' && !(ENQUIRY_STAGES as readonly unknown[]).includes(stage)) || !Number.isSafeInteger(offset) || (offset as number) < 0) throw invalid();
  const [items, count] = await Promise.all([
    q<AdEnquiry>(`SELECT ${FIELDS} FROM staff_auth.enquiries WHERE category = 'advertising' AND ($1 = 'all' OR stage = $1) ORDER BY created_at DESC, id LIMIT ${PAGE + 1} OFFSET $2`, [stage, offset]),
    one<{ n: number }>(`SELECT count(*)::int AS n FROM staff_auth.enquiries WHERE category = 'advertising' AND stage = 'new'`),
  ]);
  return { items: items.slice(0, PAGE), more: items.length > PAGE, fresh: count?.n ?? 0 };
}

async function updateEnquiry([id, change]: unknown[], actorId: string | null): Promise<AdEnquiry> {
  if (typeof id !== 'string' || !UUID.test(id) || typeof change !== 'object' || change === null) throw invalid();
  const { stage, note, campaignId } = change as Record<string, unknown>;
  if (stage !== undefined && !(ENQUIRY_STAGES as readonly unknown[]).includes(stage)) throw invalid();
  if (note !== undefined && (typeof note !== 'string' || note.length > 2000)) throw new AdminServiceError('Keep the note under 2,000 characters.', 'validation');
  if (campaignId !== undefined && (typeof campaignId !== 'string' || !(await sharedRows('campaign')).some((r) => (r.data as { id: string }).id === campaignId))) throw invalid();
  return tx(async (client) => {
    const row = await txOne<AdEnquiry>(client,
      `UPDATE staff_auth.enquiries SET stage = coalesce($2, stage), note = coalesce($3, note), campaign_id = coalesce($4, campaign_id), updated_at = now()
        WHERE id = $1 AND category = 'advertising' RETURNING ${FIELDS}`, [id, stage ?? null, note === undefined ? null : note.trim(), campaignId ?? null]);
    if (!row) throw new AdminServiceError('That enquiry no longer exists.', 'not-found');
    await audit({ type: 'enquiry.updated', actorId, outcome: 'success', metadata: { resource: id, status: row.stage, kind: note !== undefined ? 'note' : campaignId !== undefined ? 'campaign' : 'stage' } }, client);
    return row;
  });
}

const OWN = { listArchive: archive, listAdEnquiries: enquiries, updateAdEnquiry: updateEnquiry };

export const isDeskMethod = (method: unknown): method is string => typeof method === 'string' && (Object.hasOwn(OWN, method) || isEditionMethod(method));

/** The caller has already checked the permission for `method`. */
export async function runDesk(method: string, args: unknown[], actorId: string | null): Promise<{ result: unknown; publicChange?: boolean }> {
  if (isEditionMethod(method)) return runEdition(method, args, actorId);
  return { result: await OWN[method as keyof typeof OWN](args, actorId) };
}

export { holdBackEditions };
