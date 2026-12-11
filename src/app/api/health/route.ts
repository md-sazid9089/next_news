import { getCms, hasDatabase } from '@/cms/client';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Readiness probe for monitoring. Reports status only, never configuration or errors. */
export async function GET() {
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (!hasDatabase()) return Response.json({ status: 'ok', database: 'not-configured' }, { headers });
  try {
    const cms = await getCms();
    await cms.count({ collection: 'records', where: { key: { equals: 'doc:settings' } } });
    return Response.json({ status: 'ok', database: 'ok' }, { headers });
  } catch {
    return Response.json({ status: 'degraded', database: 'unavailable' }, { status: 503, headers });
  }
}
