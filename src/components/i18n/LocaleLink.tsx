'use client';

import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ComponentProps } from 'react';

type Props = ComponentProps<typeof NextLink>;

function localizeHref(href: Props['href'], isBn: boolean): Props['href'] {
  if (typeof href !== 'string') return href;
  if (!href.startsWith('/') || href.startsWith('/bn') || href.startsWith('/en') || href.startsWith('/_next')) return href;
  return isBn ? `/bn${href === '/' ? '' : href}` : href;
}

/**
 * A page holds well over a hundred links, and Next prefetches every one that scrolls into view. Here a link is
 * prefetched only once the reader points at, touches or focuses it, which keeps navigation quick without asking the
 * server for pages nobody opens.
 */
export default function LocaleLink({ href, prefetch, onMouseEnter, onTouchStart, onFocus, ...props }: Props) {
  const [intent, setIntent] = useState(false);
  const pathname = usePathname();
  const isBn = pathname?.startsWith('/bn') ?? false;
  return (
    <NextLink
      href={localizeHref(href, isBn)}
      prefetch={prefetch ?? (intent ? null : false)}
      onMouseEnter={(e) => { setIntent(true); onMouseEnter?.(e); }}
      onTouchStart={(e) => { setIntent(true); onTouchStart?.(e); }}
      onFocus={(e) => { setIntent(true); onFocus?.(e); }}
      {...props}
    />
  );
}
