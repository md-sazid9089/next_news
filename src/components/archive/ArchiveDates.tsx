'use client';

import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Calendar } from '@/components/calendar/Calendar';
import Link from '@/components/i18n/LocaleLink';
import type { Locale } from '@/i18n/config';
import { countByMonth } from '@/lib/archive';
import { dayDate, formatDate, formatMonth } from '@/lib/edition';
import { storyCount } from './labels';
import s from './Archive.module.css';

interface Props {
  locale: Locale;
  days: Record<string, number>;
  first: string;
  today: string;
  /** Undefined while all dates are shown. */
  day?: string;
}

function Dates({ locale, days, first, today, day }: Props) {
  const bn = locale === 'bn';
  const [month, setMonth] = useState((day ?? today).slice(0, 7));
  const months = countByMonth(days).slice(0, 12);
  return (
    <>
      <Calendar locale={locale} days={days} first={first} today={today} selected={day} counts describe={(n) => storyCount(n, locale)} hrefFor="/archive" month={month} onMonth={setMonth} />
      {months.length > 0 && (
        <div className={s.months}>
          <h2 className="headline">{bn ? 'মাস ধরে দেখুন' : 'Browse by month'}</h2>
          {months.map(([key, n]) => (
            <button key={key} type="button" aria-pressed={key === month} onClick={() => setMonth(key)}><span>{formatMonth(key, locale)}</span><span>{storyCount(n, locale)}</span></button>
          ))}
        </div>
      )}
    </>
  );
}

/** The calendar beside the stories on desktop. */
export function DateSidebar(props: Props) {
  return <Dates {...props} />;
}

/** Phones and tablets: previous day, date sheet, next day. */
export function DateBar({ previous, next, ...props }: Props & { previous?: string; next?: string }) {
  const { locale, day } = props;
  const bn = locale === 'bn';
  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const step = (target: string | undefined, label: string, icon: React.ReactNode) => target
    ? <Link href={`/archive/${target}`} aria-label={label}>{icon}</Link>
    : <span aria-hidden="true" className={s.off}>{icon}</span>;
  return (
    <div className={s.dateBar}>
      {step(previous, bn ? 'আগের প্রকাশের দিন' : 'Previous available day', <ChevronLeft size={20} aria-hidden />)}
      <button type="button" aria-haspopup="dialog" onClick={() => { setOpen(true); sheet.current?.showModal(); }}>
        <CalendarDays size={18} aria-hidden /><span className="visually-hidden">{bn ? 'তারিখ বাছুন: ' : 'Choose date: '}</span>{day ? formatDate(dayDate(day).toISOString(), locale) : bn ? 'সব তারিখ' : 'All dates'}
      </button>
      {step(next, bn ? 'পরের প্রকাশের দিন' : 'Next available day', <ChevronRight size={20} aria-hidden />)}
      <dialog ref={sheet} className={s.sheet} aria-label={bn ? 'তারিখ বাছুন' : 'Choose date'} onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).closest('a')) sheet.current?.close(); }}>
        <div className={s.sheetHead}><h2 className="headline">{bn ? 'তারিখ বাছুন' : 'Choose date'}</h2><button type="button" onClick={() => sheet.current?.close()} aria-label={bn ? 'বন্ধ করুন' : 'Close'}><X size={20} aria-hidden /></button></div>
        {open && <Dates {...props} />}
      </dialog>
    </div>
  );
}
