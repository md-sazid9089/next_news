'use client';

import { usePathname, useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { LOCALE_COOKIE, type Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';

const ONE_YEAR = 60 * 60 * 24 * 365;

export function localizedPath(pathname: string, targetLocale: Locale): string {
  const path = pathname.startsWith('/bn') ? pathname.slice(3) || '/' : pathname.startsWith('/en') ? pathname.slice(3) || '/' : pathname;
  return targetLocale === 'bn' ? `/bn${path === '/' ? '' : path}` : path;
}

function rememberLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}

/**
 * Single EN/BN toggle. It keeps the current page, query string and hash, and
 * stores the choice in a cookie so the proxy can restore it on later visits.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const isBn = pathname === '/bn' || pathname.startsWith('/bn/');
  const target: Locale = isBn ? 'en' : 'bn';
  const href = localizedPath(pathname, target);

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    rememberLocale(target);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    router.push(`${href}${window.location.search}${window.location.hash}`);
  };

  return (
    <a
      href={href}
      lang={target}
      hrefLang={target}
      onClick={onClick}
      className={className}
      title={t(isBn ? 'bn' : 'en', isBn ? 'switchToEnglish' : 'switchToBangla')}
      data-testid="language-switch"
    >
      {isBn ? 'English' : 'বাংলা'}
    </a>
  );
}
