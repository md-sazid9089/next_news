import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_INTERNAL_PREFIX, isWithin, resolveAdminBasePath } from '@/admin/paths';
import { LOCALE_COOKIE } from '@/i18n/config';
import { isPublicPath } from '@/lib/routing';

const ONE_YEAR = 60 * 60 * 24 * 365;
const EXPLICIT_EN = /^\/en(?=\/|$)/;

/** Every unknown address shows the same not-found page, so it is rendered and cached once per language. */
const NOT_FOUND = '__not-found';
const known = (pathname: string) => isPublicPath(pathname.split('/').filter(Boolean));

function isBanglaPath(pathname: string): boolean {
  return pathname === '/bn' || pathname.startsWith('/bn/');
}

function adminResponse(request: NextRequest, pathname: string): NextResponse | null {
  // The internal admin segment is never reachable directly.
  if (isWithin(pathname, ADMIN_INTERNAL_PREFIX)) {
    return NextResponse.rewrite(new URL(`/en/${NOT_FOUND}`, request.url));
  }
  const base = resolveAdminBasePath(process.env.TNN_ADMIN_PATH, process.env.NODE_ENV);
  if (!base || !isWithin(pathname, base)) return null;
  const url = request.nextUrl.clone();
  url.pathname = `${ADMIN_INTERNAL_PREFIX}${pathname.slice(base.length)}`;
  const response = NextResponse.rewrite(url);
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Frame-Options', 'DENY');
  return response;
}

/** Public staff account pages (password reset, invitations): no locale rewrite, never cached, indexed or framed. */
function staffAccountResponse(pathname: string): NextResponse | null {
  if (pathname !== '/staff-account' && !pathname.startsWith('/staff-account/')) return null;
  const response = NextResponse.next();
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Frame-Options', 'DENY');
  return response;
}

/**
 * English keeps the existing unprefixed URLs (internally rewritten to /en),
 * Bangla lives under /bn. A remembered Bangla preference sends unprefixed
 * visits to the matching /bn page; new visitors always get English.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const admin = adminResponse(request, pathname);
  if (admin) return admin;
  const account = staffAccountResponse(pathname);
  if (account) return account;
  const preferred = request.cookies.get(LOCALE_COOKIE)?.value;

  // Only top-level page loads change the remembered language; prefetches and
  // RSC requests from a page being left must not overwrite the reader's choice.
  const isDocument = request.headers.get('sec-fetch-dest') === 'document';

  if (isBanglaPath(pathname)) {
    const response = known(pathname.slice(3)) ? NextResponse.next() : NextResponse.rewrite(new URL(`/bn/${NOT_FOUND}`, request.url));
    if (preferred !== 'bn' && isDocument) response.cookies.set(LOCALE_COOKIE, 'bn', { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });
    return response;
  }

  if (EXPLICIT_EN.test(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.replace(EXPLICIT_EN, '') || '/';
    const response = NextResponse.redirect(url);
    response.cookies.set(LOCALE_COOKIE, 'en', { path: '/', maxAge: ONE_YEAR, sameSite: 'lax' });
    return response;
  }

  // Restore Bangla only for fresh entries (typed URL, bookmark, new visit) so
  // explicit English links and back/forward history are respected.
  const fetchSite = request.headers.get('sec-fetch-site');
  const freshEntry = fetchSite === null || fetchSite === 'none';
  if (preferred === 'bn' && freshEntry) {
    const url = request.nextUrl.clone();
    url.pathname = `/bn${pathname === '/' ? '' : pathname}`;
    return NextResponse.redirect(url);
  }

  const url = request.nextUrl.clone();
  url.pathname = known(pathname) ? `/en${pathname === '/' ? '' : pathname}` : `/en/${NOT_FOUND}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ['/((?!_next|api|img/|.*\\..*).*)'],
};
