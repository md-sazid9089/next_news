export const locales = ['en', 'bn'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';
export const banglaLocale: Locale = 'bn';
/** Cookie that remembers the reader's language choice across visits. */
export const LOCALE_COOKIE = 'tnn_locale';

export function isLocale(value: string | undefined): value is Locale {
  return value === 'en' || value === 'bn';
}

export function localeFromParam(value: string | string[] | undefined): Locale {
  const first = Array.isArray(value) ? value[0] : value;
  return isLocale(first) ? first : defaultLocale;
}
