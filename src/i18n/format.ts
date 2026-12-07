import type { Locale } from './config';

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Renders ASCII digits as Bengali numerals for the Bangla edition. */
export function localizeDigits(value: string | number, locale: Locale): string {
  const text = String(value);
  return locale === 'bn' ? text.replace(/[0-9]/g, (d) => BANGLA_DIGITS[Number(d)]!) : text;
}
