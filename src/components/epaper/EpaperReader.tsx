'use client';

import { CalendarDays, ChevronLeft, ChevronRight, Download, LayoutGrid, Minus, Plus, Share2, TextSelect, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Calendar } from '@/components/calendar/Calendar';
import { SmartImage } from '@/components/common/SmartImage';
import Link from '@/components/i18n/LocaleLink';
import { PAGE_COUNT, PAGE_NAMES } from '@/epaper/pages';
import type { PageLayout, PaperStory } from '@/epaper/types';
import type { Locale } from '@/i18n/config';
import { localizeDigits } from '@/i18n/format';
import { dayDate, formatDate, formatShortDay, weekdayName } from '@/lib/edition';
import { Paper, pageNumber } from './Paper';
import s from './Epaper.module.css';

export type ReaderStory = Omit<PaperStory, 'paragraphs'> & { paragraphs?: string[] };
export interface ReaderEdition {
  revision: number;
  pages: PageLayout[];
  stories: Record<string, ReaderStory>;
  /** Current address of each story that is still published. */
  open: Record<string, string>;
}
export interface PastEdition { date: string; page: PageLayout; stories: Record<string, Pick<ReaderStory, 'id' | 'headline' | 'excerpt' | 'image'>> }

interface Props {
  locale: Locale;
  date: string;
  today: string;
  /** Days with an edition, newest first. */
  days: string[];
  page: number;
  edition: ReaderEdition | null;
  past: PastEdition[];
  previous?: string;
  next?: string;
}

export function EpaperReader({ locale, date, today, days, page: opened, edition, past, previous, next }: Props) {
  const bn = locale === 'bn';
  const tr = (en: string, bangla: string) => (bn ? bangla : en);
  const num = (n: number) => localizeDigits(n, locale);
  const prefix = bn ? '/bn' : '';
  const [page, setPage] = useState(opened);
  const [zoom, setZoom] = useState(1);
  const [article, setArticle] = useState('');
  const [picking, setPicking] = useState(false);
  const [sheet, setSheet] = useState<'pages' | 'read' | null>(null);
  const [copied, setCopied] = useState(false);
  const [texts, setTexts] = useState<Record<string, string[]>>({});
  const top = useRef<HTMLDivElement>(null);
  const swipe = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dateButton = useRef<HTMLButtonElement>(null);
  const thumbs = useRef<HTMLElement>(null);

  // The page opened comes with its text; the other seven follow in one cacheable request.
  const revision = edition?.revision;
  useEffect(() => {
    if (!revision) return;
    const stop = new AbortController();
    fetch(`/api/epaper/${locale}/${date}?r=${revision}`, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((found: { texts: Record<string, string[]> } | null) => { if (found) setTexts(found.texts); })
      .catch(() => undefined);
    return () => stop.abort();
  }, [locale, date, revision]);
  const stories: Record<string, ReaderStory> = edition
    ? Object.fromEntries(Object.entries(edition.stories).map(([id, story]) => [id, story.paragraphs ? story : { ...story, paragraphs: texts[id] }]))
    : {};

  const bare = Object.fromEntries(Object.entries(stories).map(([id, story]) => [id, { ...story, paragraphs: undefined }]));

  const go = useCallback((to: number, scroll = true) => {
    if (to < 0 || to >= PAGE_COUNT) return;
    setPage(to);
    setArticle('');
    // The address follows the page for sharing. Next's own router is left out: this is still one visit to one page.
    History.prototype.replaceState.call(window.history, window.history.state, '', `${prefix}/e-paper/${date}${to ? `/${to + 1}` : ''}`);
    const strip = swipe.current;
    if (scroll && strip?.clientWidth) strip.scrollTo({ left: to * strip.clientWidth, behavior: 'smooth' });
  }, [date, prefix]);

  useEffect(() => {
    const strip = swipe.current;
    if (strip?.clientWidth) strip.scrollLeft = opened * strip.clientWidth;
  }, [opened]);

  useEffect(() => {
    const current = thumbs.current?.querySelector<HTMLElement>('[aria-current]');
    if (thumbs.current && current) thumbs.current.scrollTop = current.offsetTop - 8;
  }, [page]);

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && picking) { setPicking(false); dateButton.current?.focus(); return; }
      if (!edition || picking || e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest?.('input, textarea, dialog, [data-zoomed]')) return;
      if (e.key === 'ArrowRight') go(page + 1);
      if (e.key === 'ArrowLeft') go(page - 1);
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [edition, go, page, picking]);

  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const swiped = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const strip = swipe.current;
      if (!strip?.clientWidth) return;
      const at = Math.round(strip.scrollLeft / strip.clientWidth);
      if (at !== page) go(at, false);
    }, 90);
  };

  const openSheet = (kind: 'pages' | 'read') => { setSheet(kind); if (!dialog.current?.open) dialog.current?.showModal(); };
  const choose = (id: string) => { setArticle(id); if (swipe.current?.clientWidth) openSheet('read'); };

  const share = async () => {
    const url = `${window.location.origin}${prefix}/e-paper/${date}${page ? `/${page + 1}` : ''}`;
    const title = `${tr('The Next News e-paper', 'দ্য নেক্সট নিউজ ই-পেপার')}, ${formatDate(dayDate(date).toISOString(), locale)}, ${PAGE_NAMES[locale][page]}`;
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* The reader closed the share sheet. */ }
  };

  const dayCounts = Object.fromEntries(days.map((d) => [d, 1]));
  const calendar = (
    <>
      <Calendar locale={locale} days={dayCounts} first={days.at(-1) ?? today} today={today} last={days[0] && days[0] > today ? days[0] : today} selected={date} hrefFor="/e-paper"
        describe={(n) => (n ? tr('e-paper available', 'ই-পেপার আছে') : tr('no e-paper', 'ই-পেপার নেই'))} />
      <p className={s.hint}>{tr('Bold dates have an e-paper.', 'গাঢ় তারিখে ই-পেপার আছে।')}</p>
    </>
  );

  const thumbList = edition && edition.pages.map((p, i) => (
    <button key={i} type="button" aria-current={i === page ? 'page' : undefined} aria-label={`${pageNumber(i, locale)}, ${PAGE_NAMES[locale][i]}`} onClick={() => { dialog.current?.close(); go(i); }}>
      <Paper page={p} index={i} date={date} lang={locale} stories={bare} shown={124} />{num(i + 1)}
    </button>
  ));

  const story = article ? stories[article] : undefined;
  const panel = edition && (story ? (
    <div className={s.article}>
      <button type="button" className={s.back} onClick={() => setArticle('')}><ChevronLeft size={16} aria-hidden />{tr('All stories on this page', 'এই পৃষ্ঠার সব সংবাদ')}</button>
      <p className="meta">{story.section}</p>
      <h3 className="headline">{story.headline}</h3>
      {story.image && <div className={s.photo}><SmartImage src={story.image.src} alt="" fill sizes="360px" style={{ objectFit: 'cover', objectPosition: story.image.position }} /></div>}
      {story.excerpt && story.excerpt !== story.paragraphs?.[0] && <p><b>{story.excerpt}</b></p>}
      {story.paragraphs ? story.paragraphs.map((p, i) => <p key={i}>{p}</p>) : <p role="status">{tr('Loading the text…', 'লেখা লোড হচ্ছে…')}</p>}
      {edition.open[story.id]
        ? <Link href={edition.open[story.id]!} className={`${s.btn} ${s.solid} ${s.wide}`}>{tr('Open the full story', 'পুরো সংবাদ পড়ুন')}</Link>
        : <p className={s.hint}>{tr('This story is no longer on the website. It is kept here as printed.', 'সংবাদটি এখন ওয়েবসাইটে নেই। ই-পেপারে যেমন ছাপা হয়েছিল, তেমনই রাখা হয়েছে।')}</p>}
    </div>
  ) : (
    <>
      <h2 className="headline">{tr('On this page', 'এই পৃষ্ঠায় আছে')}</h2>
      <ul>{edition.pages[page]!.stories.map((p) => <li key={p.id}><button type="button" className="headline" onClick={() => setArticle(p.id)}>{stories[p.id]?.headline}</button></li>)}</ul>
      <p className={s.hint}>{tr('Choose a story here or on the page to read it as text.', 'টেক্সট আকারে পড়তে এখান থেকে বা পৃষ্ঠার ওপর একটি সংবাদ বেছে নিন।')}</p>
    </>
  ));

  const dayLink = (to: string | undefined, label: string, icon: React.ReactNode) => (to
    ? <Link className={`${s.btn} ${s.square} ${s.desk}`} href={`/e-paper/${to}`} aria-label={label}>{icon}</Link>
    : <span className={`${s.btn} ${s.square} ${s.desk}`} aria-disabled="true">{icon}</span>);
  const pdf = `/api/epaper/${locale}/${date}/pdf?r=${revision}`;
  const step = (n: number, icon: React.ReactNode, className = '') => (
    <button type="button" className={className} disabled={page + n < 0 || page + n >= PAGE_COUNT} onClick={() => go(page + n)} aria-label={n < 0 ? tr('Previous page', 'আগের পৃষ্ঠা') : tr('Next page', 'পরের পৃষ্ঠা')}>{icon}</button>
  );
  const square = `${s.btn} ${s.square}`;

  return (
    <div className={s.epaper} ref={top}>
      <div className={s.bar}>
        <div className={`container ${s.barRow}`}>
          <h1 className="headline">{tr('E-paper', 'ই-পেপার')}</h1>
          <div className={s.group}>
            {dayLink(previous, tr('Previous edition', 'আগের সংস্করণ'), <ChevronLeft size={18} aria-hidden />)}
            <button type="button" ref={dateButton} className={s.btn} aria-expanded={picking} onClick={() => setPicking(!picking)}><CalendarDays size={17} aria-hidden />{formatDate(dayDate(date).toISOString(), locale)}</button>
            {dayLink(next, tr('Next edition', 'পরের সংস্করণ'), <ChevronRight size={18} aria-hidden />)}
            {picking && <div className={s.pop}>{calendar}</div>}
          </div>
          <span className={s.space} />
          {edition && <>
            <div className={`${s.group} ${s.desk}`}>
              {step(-1, <ChevronLeft size={18} aria-hidden />, square)}
              <output aria-live="polite">{pageNumber(page, locale)} / {num(PAGE_COUNT)}</output>
              {step(1, <ChevronRight size={18} aria-hidden />, square)}
            </div>
            <div className={`${s.group} ${s.desk}`}>
              <button type="button" className={square} disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.25)} aria-label={tr('Zoom out', 'ছোট করুন')}><Minus size={18} aria-hidden /></button>
              <output className={s.percent}>{num(zoom * 100)}%</output>
              <button type="button" className={square} disabled={zoom >= 2} onClick={() => setZoom(zoom + 0.25)} aria-label={tr('Zoom in', 'বড় করুন')}><Plus size={18} aria-hidden /></button>
            </div>
            <button type="button" className={s.btn} onClick={share} aria-label={tr('Share this page', 'পৃষ্ঠাটি শেয়ার করুন')}><Share2 size={17} aria-hidden /><span className={s.label} role="status">{copied ? tr('Link copied', 'লিংক কপি হয়েছে') : tr('Share', 'শেয়ার')}</span></button>
            <a className={`${s.btn} ${s.solid}`} href={pdf} download aria-label={tr('Download PDF', 'পিডিএফ ডাউনলোড')}><Download size={17} aria-hidden /><span className={s.desk}>{tr('Download PDF', 'পিডিএফ ডাউনলোড')}</span></a>
          </>}
        </div>
      </div>
      {edition ? <>
        <div className={`container ${s.view}`}>
          <nav ref={thumbs} className={s.thumbs} aria-label={tr('Pages', 'পৃষ্ঠা')}>{thumbList}</nav>
          <div className={`${s.stage} ${zoom > 1 ? s.zoomed : ''}`} {...(zoom > 1 ? { 'data-zoomed': '', tabIndex: 0 } : {})} role="region" aria-label={`${pageNumber(page, locale)}, ${PAGE_NAMES[locale][page]}`}>
            <div style={{ width: `${zoom * 100}%` }}><Paper page={edition.pages[page]!} index={page} date={date} lang={locale} stories={stories} shown={zoom > 1 ? 1400 : 860} onStory={choose} selected={article} eager={page === opened} /></div>
          </div>
          <section className={s.read} aria-live="polite">{panel}</section>
        </div>
        <div className={s.phone}>
          <div className={s.swipe} ref={swipe} onScroll={swiped} tabIndex={0} role="region" aria-label={tr('Pages', 'পৃষ্ঠা')}>
            {edition.pages.map((p, i) => <div key={i} inert={i !== page}><Paper page={p} index={i} date={date} lang={locale} stories={Math.abs(i - page) < 2 ? stories : bare} shown={390} onStory={choose} selected={article} /></div>)}
          </div>
          <p className={s.tip}>{tr('Swipe to turn the page. Tap a story to read it.', 'পৃষ্ঠা বদলাতে সোয়াইপ করুন। পড়তে সংবাদে চাপ দিন।')}</p>
          <div className={s.controls}>
            {step(-1, <ChevronLeft size={20} aria-hidden />)}
            <output>{num(page + 1)} / {num(PAGE_COUNT)}</output>
            <button type="button" onClick={() => openSheet('pages')}><LayoutGrid size={18} aria-hidden />{tr('Pages', 'সব পৃষ্ঠা')}</button>
            <button type="button" className={s.primary} onClick={() => { setArticle(''); openSheet('read'); }}><TextSelect size={18} aria-hidden />{tr('Read text', 'টেক্সট পড়ুন')}</button>
            {step(1, <ChevronRight size={20} aria-hidden />)}
          </div>
        </div>
      </> : (
        <div className={s.none}>
          <h2 className="headline">{days.length ? tr('There was no e-paper on this day', 'এই দিনে ই-পেপার প্রকাশিত হয়নি') : tr('The first e-paper is on its way', 'প্রথম ই-পেপার শিগগিরই আসছে')}</h2>
          <p>{days.length ? tr('The day’s stories are still in the archive.', 'দিনটির সংবাদগুলো আর্কাইভে পড়তে পারবেন।') : tr('Until then, every published story is in the archive.', 'এর আগে প্রকাশিত সব সংবাদ আর্কাইভে পড়তে পারবেন।')}</p>
          <div>
            {previous && <Link className={`${s.btn} ${s.solid}`} href={`/e-paper/${previous}`}><ChevronLeft size={16} aria-hidden />{tr('E-paper of ', 'ই-পেপার, ')}{formatShortDay(previous, locale)}</Link>}
            {next && <Link className={`${s.btn} ${s.solid}`} href={`/e-paper/${next}`}>{tr('E-paper of ', 'ই-পেপার, ')}{formatShortDay(next, locale)}<ChevronRight size={16} aria-hidden /></Link>}
            <Link className={s.btn} href={days.length && date <= today ? `/archive/${date}` : '/archive'}>{tr('Open the archive', 'আর্কাইভ দেখুন')}</Link>
          </div>
        </div>
      )}
      {past.length > 0 && (
        <section className={s.past}>
          <div className="container">
            <h2 className="headline">{tr('Past editions', 'আগের সংস্করণ')}</h2>
            <ul>{past.map((e) => (
              <li key={e.date}><Link href={`/e-paper/${e.date}`}>
                <Paper page={e.page} index={0} date={e.date} lang={locale} stories={e.stories} shown={210} />
                <span className={`headline ${s.pastDay}`}>{formatShortDay(e.date, locale)}</span><span className="meta">{weekdayName(e.date, locale)}</span>
              </Link></li>
            ))}</ul>
            <div className={s.foot}><button type="button" className={s.btn} onClick={() => { setPicking(true); top.current?.scrollIntoView(); }}><CalendarDays size={17} aria-hidden />{tr('Choose another date', 'অন্য তারিখ বেছে নিন')}</button></div>
          </div>
        </section>
      )}
      <dialog ref={dialog} className={s.sheet} onClose={() => setSheet(null)} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }} aria-label={sheet === 'pages' ? tr('Pages', 'সব পৃষ্ঠা') : pageNumber(page, locale)}>
        <div className={s.sheetHead}><h2 className="headline">{sheet === 'pages' ? tr('Pages', 'সব পৃষ্ঠা') : pageNumber(page, locale)}</h2><button type="button" onClick={() => dialog.current?.close()} aria-label={tr('Close', 'বন্ধ করুন')}><X size={20} aria-hidden /></button></div>
        {sheet === 'pages' && <nav className={`${s.thumbs} ${s.sheetThumbs}`} aria-label={tr('Pages', 'পৃষ্ঠা')}>{thumbList}</nav>}
        {sheet === 'read' && <section className={`${s.read} ${s.sheetRead}`}>{panel}</section>}
      </dialog>
    </div>
  );
}
