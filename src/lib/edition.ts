/**
 * The demo edition is pinned to the capture date of the reference homepage so
 * relative timestamps are deterministic on the server and the client.
 */
export const EDITION_DATE = new Date('2026-12-04T12:00:00+06:00');

/** Bangladesh Standard Time offset (UTC+6) in milliseconds. */
const BST_OFFSET = 6 * 60 * 60 * 1000;

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function toBst(date: Date): Date {
  return new Date(date.getTime() + BST_OFFSET);
}

export function minutesAgo(minutes: number): string {
  return new Date(EDITION_DATE.getTime() - minutes * 60_000).toISOString();
}

/** "3 December 2026" — rendered uppercase by metadata styles. */
export function formatDate(iso: string): string {
  const d = toBst(new Date(iso));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "Friday, December 4, 2026" */
export function formatLongDate(date: Date = EDITION_DATE): string {
  const d = toBst(date);
  return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** "Fri Dec 4, 2026 12:00 PM" — used on article detail pages. */
export function formatDateTime(iso: string): string {
  const d = toBst(new Date(iso));
  const h = d.getUTCHours();
  const m = d.getUTCMinutes().toString().padStart(2, '0');
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${DAYS[d.getUTCDay()]?.slice(0, 3)} ${MONTHS[d.getUTCMonth()]?.slice(0, 3)} ${d.getUTCDate()}, ${d.getUTCFullYear()} ${hour12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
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
