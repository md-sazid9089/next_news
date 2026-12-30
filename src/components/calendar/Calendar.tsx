'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import Link from '@/components/i18n/LocaleLink';
import type { Locale } from '@/i18n/config';
import { localizeDigits } from '@/i18n/format';
import { addDays } from '@/lib/archive';
import { dayDate, formatLongDate, formatMonth } from '@/lib/edition';
import s from './Calendar.module.css';

const WEEKDAYS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], bn: ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'] };

interface Props {
  locale: Locale;
  /** Day → count. Days that are missing or zero have nothing to show. */
  days: Record<string, number>;
  first: string;
  today: string;
  /** The last day that can be chosen; today unless given. */
  last?: string;
  selected?: string;
  counts?: boolean;
  /** Lets empty days be chosen as well (creating an edition). */
  allowEmpty?: boolean;
  /** What a count means, for screen readers. */
  describe: (count: number) => string;
  /** Links for readers; a callback for the newsroom. */
  hrefFor?: string;
  onPick?: (day: string) => void;
  /** Month shown (`YYYY-MM`) when controlled from outside. */
  month?: string;
  onMonth?: (month: string) => void;
}

const monthOf = (day: string) => day.slice(0, 7);
const shiftMonth = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

export function Calendar({ locale, days, first, today, last = today, selected, counts, allowEmpty, describe, hrefFor, onPick, month: controlled, onMonth }: Props) {
  const bn = locale === 'bn';
  const [own, setOwn] = useState(monthOf(selected ?? last));
  const month = controlled ?? own;
  const setMonth = onMonth ?? setOwn;
  const table = useRef<HTMLTableElement>(null);
  const start = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  const length = new Date(Date.parse(`${shiftMonth(month, 1)}-01T00:00:00Z`) - 86_400_000).getUTCDate();
  const cells = [...Array<null>(start).fill(null), ...Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const open = (day: string) => day >= first && day <= last && Boolean(allowEmpty || days[day]);
  const focusable = selected && monthOf(selected) === month && open(selected) ? selected : cells.find((d) => d && open(d));

  const keys = (e: KeyboardEvent) => {
    const day = (e.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!day || !step) return;
    e.preventDefault();
    for (let next = addDays(day, step), i = 0; i < 31 && monthOf(next) === month; i++, next = addDays(next, step)) {
      const target = table.current?.querySelector<HTMLElement>(`[data-day="${next}"]:not([aria-disabled])`);
      if (target) return target.focus();
    }
  };

  const cell = (day: string) => {
    const n = days[day] ?? 0;
    const inRange = day >= first && day <= last;
    const inner = <>{localizeDigits(Number(day.slice(8)), locale)}{counts && inRange && <small>{n ? localizeDigits(n, locale) : '–'}</small>}</>;
    const common = {
      'data-day': day,
      'aria-label': `${formatLongDate(dayDate(day), locale)}${inRange ? `, ${describe(n)}` : ''}`,
      className: `${s.day} ${n ? s.has : ''}`,
      ...(day === today ? { 'data-today': '' } : {}),
      ...(day === selected ? { 'data-selected': '' } : {}),
    };
    if (!open(day)) return <span {...common} role="img">{inner}</span>;
    const tabIndex = day === focusable ? 0 : -1;
    return hrefFor
      ? <Link {...common} href={`${hrefFor}/${day}`} tabIndex={tabIndex} prefetch={false} aria-current={day === selected ? 'page' : undefined}>{inner}</Link>
      : <button {...common} type="button" tabIndex={tabIndex} aria-pressed={day === selected} onClick={() => onPick?.(day)}>{inner}</button>;
  };

  return (
    <div className={s.cal}>
      <header>
        <button type="button" disabled={month <= monthOf(first)} onClick={() => setMonth(shiftMonth(month, -1))} aria-label={bn ? 'আগের মাস' : 'Previous month'}><ChevronLeft size={20} aria-hidden /></button>
        <b aria-live="polite">{formatMonth(month, locale)}</b>
        <button type="button" disabled={month >= monthOf(last)} onClick={() => setMonth(shiftMonth(month, 1))} aria-label={bn ? 'পরের মাস' : 'Next month'}><ChevronRight size={20} aria-hidden /></button>
      </header>
      <table ref={table} onKeyDown={keys}>
        <thead><tr>{WEEKDAYS[locale].map((w) => <th key={w} scope="col">{w}</th>)}</tr></thead>
        <tbody>
          {Array.from({ length: Math.ceil(cells.length / 7) }, (_, row) => (
            <tr key={row}>{Array.from({ length: 7 }, (_, i) => { const day = cells[row * 7 + i]; return <td key={i}>{day && cell(day)}</td>; })}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
