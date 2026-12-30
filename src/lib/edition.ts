/**
 * The demo edition is pinned to the capture date of the reference homepage so
 * relative timestamps are deterministic on the server and the client. Display
 * formatting still uses the Asia/Dhaka timezone explicitly.
 */
import type { Locale } from '@/i18n/config';
import { localizeDigits } from '@/i18n/format';

export const EDITION_DATE = new Date('2026-12-04T12:00:00+06:00');

/** Set at build time when a database is configured (see next.config.ts). */
const LIVE = process.env.NEXT_PUBLIC_LIVE_EDITION === '1';

/** The real time on a live newsroom; the pinned edition for the static demo. */
const editionNow = () => (LIVE ? new Date() : EDITION_DATE);

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];
const DAYS_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];

function banglaDayPeriod(hour: number): string {
  if (hour >= 4 && hour < 6) return 'ভোর';
  if (hour >= 6 && hour < 12) return 'সকাল';
  if (hour >= 12 && hour < 15) return 'দুপুর';
  if (hour >= 15 && hour < 18) return 'বিকেল';
  if (hour >= 18 && hour < 20) return 'সন্ধ্যা';
  return 'রাত';
}

const dhakaDateTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Dhaka',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  weekday: 'long',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
});

interface DhakaParts {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
}

function toDhaka(date: Date): DhakaParts {
  const parts = dhakaDateTime.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return {
    year: Number(get('year')),
    month: Number(get('month')) - 1,
    day: Number(get('day')),
    weekday: DAYS.indexOf(get('weekday')),
    hour: Number(get('hour')) % 24,
    minute: Number(get('minute')),
  };
}

export function minutesAgo(minutes: number): string {
  return new Date(EDITION_DATE.getTime() - minutes * 60_000).toISOString();
}

/** "3 December 2026" — rendered uppercase by metadata styles. */
export function formatDate(iso: string, locale: Locale = 'en'): string {
  const d = toDhaka(new Date(iso));
  if (locale === 'bn') return localizeDigits(`${d.day} ${MONTHS_BN[d.month]} ${d.year}`, locale);
  return `${d.day} ${MONTHS[d.month]} ${d.year}`;
}

/** "Friday, December 4, 2026" */
export function formatLongDate(date: Date = editionNow(), locale: Locale = 'en'): string {
  const d = toDhaka(date);
  if (locale === 'bn') return localizeDigits(`${DAYS_BN[d.weekday]}, ${d.day} ${MONTHS_BN[d.month]} ${d.year}`, locale);
  return `${DAYS[d.weekday]}, ${MONTHS[d.month]} ${d.day}, ${d.year}`;
}

/** "Fri Dec 4, 2026 12:00 PM" — used on article detail pages. */
export function formatDateTime(iso: string, locale: Locale = 'en'): string {
  const d = toDhaka(new Date(iso));
  const hour12 = d.hour % 12 === 0 ? 12 : d.hour % 12;
  const minute = d.minute.toString().padStart(2, '0');
  if (locale === 'bn') {
    return localizeDigits(`${DAYS_BN[d.weekday]}, ${d.day} ${MONTHS_BN[d.month]} ${d.year}, ${banglaDayPeriod(d.hour)} ${hour12}:${minute}`, locale);
  }
  return `${DAYS[d.weekday]?.slice(0, 3)} ${MONTHS[d.month]?.slice(0, 3)} ${d.day}, ${d.year} ${hour12}:${minute} ${d.hour < 12 ? 'AM' : 'PM'}`;
}

/**
 * Mirrors the reference site's "22 MIN(S)" / "6 HOUR(S)" labels for stories
 * published within the last day, falling back to a calendar date.
 */
export function formatRelative(iso: string, locale: Locale = 'en'): string {
  const diff = editionNow().getTime() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.round(diff / 60_000));
  const hours = Math.floor(minutes / 60);
  if (locale === 'bn') {
    if (minutes < 60) return `${localizeDigits(minutes, locale)} মিনিট আগে`;
    if (hours < 24) return `${localizeDigits(hours, locale)} ঘণ্টা আগে`;
    return formatDate(iso, locale);
  }
  if (minutes < 60) return `${minutes} min(s)`;
  if (hours < 24) return `${hours} hour(s)`;
  return formatDate(iso);
}

export function isSameEditionDay(iso: string): boolean {
  return editionNow().getTime() - new Date(iso).getTime() < 24 * 60 * 60 * 1000;
}

/** Midday in Dhaka on a `YYYY-MM-DD` day, for the formatters above. */
export const dayDate = (day: string) => new Date(`${day}T12:00:00+06:00`);

/** Today in Dhaka, `YYYY-MM-DD` (the pinned edition day in the static demo). */
export const editionDay = () => new Date(editionNow().getTime() + 6 * 3_600_000).toISOString().slice(0, 10);

/** "30 December", for a `YYYY-MM-DD` day. */
export function formatShortDay(day: string, locale: Locale = 'en'): string {
  const [, month, date] = day.split('-').map(Number) as [number, number, number];
  return localizeDigits(`${date} ${(locale === 'bn' ? MONTHS_BN : MONTHS)[month - 1]}`, locale);
}

/** "December 2026", for a `YYYY-MM` month. */
export function formatMonth(key: string, locale: Locale = 'en'): string {
  const [year, month] = key.split('-').map(Number) as [number, number];
  return localizeDigits(`${(locale === 'bn' ? MONTHS_BN : MONTHS)[month - 1]} ${year}`, locale);
}

export const weekdayName = (day: string, locale: Locale = 'en') => (locale === 'bn' ? DAYS_BN : DAYS)[toDhaka(dayDate(day)).weekday]!;

/** "6:40 pm" in Dhaka. */
export function formatTime(iso: string, locale: Locale = 'en'): string {
  const d = toDhaka(new Date(iso));
  const clock = `${d.hour % 12 || 12}:${d.minute.toString().padStart(2, '0')}`;
  return locale === 'bn' ? localizeDigits(`${banglaDayPeriod(d.hour)} ${clock}`, locale) : `${clock} ${d.hour < 12 ? 'am' : 'pm'}`;
}
