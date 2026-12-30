/** Date-based archive helpers (pure). Days are `YYYY-MM-DD` in Asia/Dhaka, which has a fixed +06:00 offset. */

const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** A real calendar day, so 2026-02-30 is refused. */
export function isDay(value: string | undefined): value is string {
  if (!value || !DAY.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
}

export const dhakaDay = (iso: string) => new Date(Date.parse(iso) + 6 * 3_600_000).toISOString().slice(0, 10);

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Day → number of stories first published that day. */
export function countByDay(stories: readonly { publishedAt: string }[]): Record<string, number> {
  const days: Record<string, number> = {};
  for (const s of stories) {
    const day = dhakaDay(s.publishedAt);
    days[day] = (days[day] ?? 0) + 1;
  }
  return days;
}

/** The nearest day with content before (-1) or after (1) `day`. */
export function nearestDay(days: readonly string[], day: string, direction: 1 | -1): string | undefined {
  return direction < 0
    ? days.reduce<string | undefined>((best, d) => (d < day && (!best || d > best) ? d : best), undefined)
    : days.reduce<string | undefined>((best, d) => (d > day && (!best || d < best) ? d : best), undefined);
}

/** Month → stories, newest month first. */
export function countByMonth(days: Record<string, number>): [string, number][] {
  const months = new Map<string, number>();
  for (const [day, n] of Object.entries(days)) months.set(day.slice(0, 7), (months.get(day.slice(0, 7)) ?? 0) + n);
  return [...months].sort((a, b) => b[0].localeCompare(a[0]));
}

/** Every word of the query appears in the headline (or its prefix). */
export function matchesHeadline(story: { headline: string; prefix?: string }, query: string): boolean {
  const text = `${story.prefix ?? ''} ${story.headline}`.normalize('NFC').toLowerCase();
  return query.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}

/** Page numbers to offer: the first, the last and those around the current one; 0 marks a gap. */
export function pageNumbers(current: number, total: number): number[] {
  const shown = Array.from({ length: total }, (_, i) => i + 1).filter((n) => n === 1 || n === total || Math.abs(n - current) < 2);
  return shown.flatMap((n, i) => (i && n - shown[i - 1]! > 1 ? [0, n] : [n]));
}
