import { editionData, liveEdition } from '@/epaper/public';
import { isLocale } from '@/i18n/config';
import { isDay } from '@/lib/archive';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** The text of an edition's stories. The address carries the revision, so an answer can be cached for a day. */
export async function GET(request: Request, { params }: { params: Promise<{ lang: string; date: string }> }) {
  const { lang, date } = await params;
  const edition = isLocale(lang) && isDay(date) ? await liveEdition(lang, date) : null;
  if (!edition) return Response.json({ error: 'not-found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const { stories } = await editionData(edition);
  const current = new URL(request.url).searchParams.get('r') === String(edition.revision);
  return Response.json({ texts: Object.fromEntries(Object.values(stories).map((s) => [s.id, s.paragraphs])) }, {
    headers: { 'Cache-Control': current ? 'public, max-age=3600, s-maxage=86400' : 'public, max-age=60', 'X-Robots-Tag': 'noindex' },
  });
}
