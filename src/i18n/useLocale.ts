'use client';

import { usePathname } from 'next/navigation';
import type { Locale } from './config';

export function useLocale(): Locale {
  const pathname = usePathname();
  return pathname?.startsWith('/bn') ? 'bn' : 'en';
}
