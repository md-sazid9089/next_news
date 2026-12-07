'use client';

import NextLink from 'next/link';
import { usePathname } from 'next/navigation';
import type { ComponentProps } from 'react';

type Props = ComponentProps<typeof NextLink>;

function localizeHref(href: Props['href'], isBn: boolean): Props['href'] {
  if (typeof href !== 'string') return href;
  if (!href.startsWith('/') || href.startsWith('/bn') || href.startsWith('/en') || href.startsWith('/_next')) return href;
  return isBn ? `/bn${href === '/' ? '' : href}` : href;
}

export default function LocaleLink({ href, ...props }: Props) {
  const pathname = usePathname();
  const isBn = pathname?.startsWith('/bn') ?? false;
  return <NextLink href={localizeHref(href, isBn)} {...props} />;
}
