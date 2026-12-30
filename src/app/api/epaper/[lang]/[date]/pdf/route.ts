import { editionPdf, liveEdition } from '@/epaper/public';
import { isLocale } from '@/i18n/config';
import { isDay } from '@/lib/archive';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** The edition as a PDF, made once when it was published. */
export async function GET(request: Request, { params }: { params: Promise<{ lang: string; date: string }> }) {
  const { lang, date } = await params;
  const edition = isLocale(lang) && isDay(date) ? await liveEdition(lang, date) : null;
  const missing = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  if (!edition) return missing();
  const etag = `"${edition.id}-${edition.revision}"`;
  const current = new URL(request.url).searchParams.get('r') === String(edition.revision);
  const headers = { ETag: etag, 'Cache-Control': current ? 'public, max-age=3600, s-maxage=86400' : 'public, max-age=60' };
  if (request.headers.get('if-none-match')?.includes(etag)) return new Response(null, { status: 304, headers });
  const bytes = await editionPdf(edition);
  if (!bytes) return missing();
  return new Response(new Uint8Array(bytes), {
    headers: { ...headers, 'Content-Type': 'application/pdf', 'Content-Length': String(bytes.length), 'Content-Disposition': `attachment; filename="the-next-news-${date}-${lang}.pdf"`, 'X-Content-Type-Options': 'nosniff' },
  });
}
