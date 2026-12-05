/**
 * The demo edition is pinned to the capture date of the reference homepage so
 * relative timestamps are deterministic on the server and the client. Display
 * formatting still uses the Asia/Dhaka timezone explicitly.
 */
export const EDITION_DATE = new Date('2026-12-04T12:00:00+06:00');

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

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
export function formatDate(iso: string): string {
  const d = toDhaka(new Date(iso));
  return `${d.day} ${MONTHS[d.month]} ${d.year}`;
}

/** "Friday, December 4, 2026" */
export function formatLongDate(date: Date = EDITION_DATE): string {
  const d = toDhaka(date);
  return `${DAYS[d.weekday]}, ${MONTHS[d.month]} ${d.day}, ${d.year}`;
}

/** "Fri Dec 4, 2026 12:00 PM" — used on article detail pages. */
export function formatDateTime(iso: string): string {
  const d = toDhaka(new Date(iso));
  const hour12 = d.hour % 12 === 0 ? 12 : d.hour % 12;
  const minute = d.minute.toString().padStart(2, '0');
  return `${DAYS[d.weekday]?.slice(0, 3)} ${MONTHS[d.month]?.slice(0, 3)} ${d.day}, ${d.year} ${hour12}:${minute} ${d.hour < 12 ? 'AM' : 'PM'}`;
}

/**
 * Mirrors the reference site's "22 MIN(S)" / "6 HOUR(S)" labels for stories
 * published within the last day, falling back to a calendar date.
 */
export function formatRelative(iso: string): string {
  const diff = EDITION_DATE.getTime() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.round(diff / 60_000));
  if (minutes < 60) return `${minutes} min(s)`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour(s)`;
  return formatDate(iso);
}

export function isSameEditionDay(iso: string): boolean {
  return EDITION_DATE.getTime() - new Date(iso).getTime() < 24 * 60 * 60 * 1000;
}
