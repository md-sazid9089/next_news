import en from '../../messages/en.json';
import bn from '../../messages/bn.json';
import type { Locale } from './config';

const messages: Record<Locale, Record<string, string>> = { en, bn };

export function t(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const table = messages[locale] ?? messages.en;
  let value = table[key] ?? messages.en[key] ?? key;
  if (vars) {
    for (const [name, replacement] of Object.entries(vars)) value = value.replaceAll(`{{${name}}}`, String(replacement));
  }
  return value;
}
