import type { Locale } from '@/i18n/config';
import { localizeDigits } from '@/i18n/format';

/** Stories on one page of results. */
export const PER_PAGE = 12;

export function storyCount(n: number, locale: Locale): string {
  if (locale === 'bn') return n ? `${localizeDigits(n, locale)}টি সংবাদ` : 'কোনো সংবাদ নেই';
  return n ? `${n} ${n === 1 ? 'story' : 'stories'}` : 'no stories';
}
