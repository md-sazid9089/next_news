import { NextResponse, after, type NextRequest } from 'next/server';
import { SESSION_COOKIE, VISITOR_COOKIE, identify, ingest, isBot } from '@/analytics/core';
import { analyticsEnabled, analyticsKey, db, pageInfo, purgeExpired, trustedIp } from '@/analytics/server';
import { sameOrigin } from '@/admin/server/request';
import { brand } from '@/config/brand';

export const dynamic = 'force-dynamic';

const MAX_BODY = 16_384;
const reply = (status: number, cookies: string[] = []) => {
  const res = new NextResponse(null, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
  for (const c of cookies) res.headers.append('Set-Cookie', c);
  return res;
};

/** Reader analytics beacon: batches of page views, engagement and ad events from the site's own pages. */
export async function POST(request: NextRequest) {
  const h = request.headers;
  const host = h.get('host');
  if (!analyticsEnabled(host)) return reply(204);
  const origin = h.get('origin');
  const site = h.get('sec-fetch-site');
  if ((site && site !== 'same-origin') || (origin && !sameOrigin(request))) return reply(403);
  if (Number(h.get('content-length') ?? 0) > MAX_BODY) return reply(413);
  const ua = h.get('user-agent') ?? '';
  if (isBot(ua) || h.get('purpose') === 'prefetch' || h.get('sec-purpose')?.includes('prefetch')) return reply(204);

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return reply(413);
    body = JSON.parse(text);
  } catch {
    return reply(400);
  }
  const events = (body as { e?: unknown })?.e;
  const viewsIn = Array.isArray(events) ? events.filter((e) => (e as { t?: unknown })?.t === 'pv') : [];
  const opensTab = viewsIn.some((e) => (e as { n?: unknown }).n === 1);
  const now = Date.now();
  const identity = identify({
    cookies: { [VISITOR_COOKIE]: request.cookies.get(VISITOR_COOKIE)?.value, [SESSION_COOKIE]: request.cookies.get(SESSION_COOKIE)?.value },
    now,
    key: analyticsKey()!,
    ip: trustedIp(h),
    ua,
    optOut: h.get('sec-gpc') === '1' || h.get('dnt') === '1',
    returning: !opensTab,
    views: viewsIn.length > 0,
    // Behind a proxy the app itself is reached over http; the forwarded protocol is what the reader used.
    secure: (h.get('x-forwarded-proto')?.split(',')[0] ?? request.nextUrl.protocol.replace(':', '')) === 'https',
  });
  try {
    await ingest(db, { body, identity, ua, ownHost: host ?? new URL(brand.siteUrl).host, now, page: pageInfo });
    after(purgeExpired);
  } catch (error) {
    console.error('[analytics] ingest failed:', error instanceof Error ? error.message : error);
  }
  return reply(204, identity.setCookies);
}
