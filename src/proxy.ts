import { NextResponse, type NextRequest } from 'next/server';
import { LOCALE_COOKIE } from '@/i18n/config';

const ONE_YEAR = 60 * 60 * 24 * 365;
const EXPLICIT_EN = /^\/en(?=\/|$)/;

function isBanglaPath(pathname: string): boolean {
  return pathname === '/bn' || pathname.startsWith('/bn/');
}

/**
 * English keeps the existing unprefixed URLs (internally rewritten to /en),
 * Bangla lives under /bn. A remembered Bangla preference sends unprefixed
 * visits to the matching /bn page; new visitors always get English.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const preferred = request.cookies.get(LOCALE_COOKIE)?.value;

  // Only top-level page loads change the remembered language; prefetches and
  // RSC requests from a page being left must not overwrite the reader's choice.
  const isDocument = request.headers.get('sec-fetch-dest') === 'document';

  if (isBanglaPath(pathname)) {
    const response = NextResponse.next();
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
  url.pathname = `/en${pathname === '/' ? '' : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ['/((?!_next|api|.*\\..*).*)'],
};
