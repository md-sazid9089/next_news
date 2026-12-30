import { ArrowRight, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Advertisement } from '@/components/common/Advertisement';
import Link from '@/components/i18n/LocaleLink';
import type { Locale } from '@/i18n/config';
import { localizedCategories } from '@/i18n/content';
import { getAds } from '@/lib/ads';
import { countByDay, dhakaDay, matchesHeadline, nearestDay } from '@/lib/archive';
import { articleHref, sectionLabel } from '@/lib/articles';
import { getContent } from '@/lib/content';
import { dayDate, editionDay, formatLongDate, formatShortDay, formatTime } from '@/lib/edition';
import type { Article } from '@/types/article';
import { ArchiveList, type ArchiveStory } from './ArchiveList';
import { DateBar, DateSidebar } from './ArchiveDates';
import { PER_PAGE, storyCount } from './labels';
import s from './Archive.module.css';

export interface ArchiveQuery {
  /** One day; undefined with `search` means all dates. */
  day?: string;
  search?: { q: string; section: string; page: number };
}

const toStory = (a: Article, locale: Locale, dated: boolean): ArchiveStory => ({
  id: a.id, href: articleHref(a), headline: a.headline, prefix: a.prefix, summary: a.summary, category: a.category, section: sectionLabel(a),
  iso: a.publishedAt, time: formatTime(a.publishedAt, locale), ...(dated ? { date: formatShortDay(dhakaDay(a.publishedAt), locale) } : {}),
  image: { src: a.image.src, position: a.image.position },
});

/** The date-based archive. It reads the published stories themselves, so publishing and withdrawing are reflected at once. */
export async function ArchivePage({ locale, query }: { locale: Locale; query: ArchiveQuery }) {
  const bn = locale === 'bn';
  const other: Locale = bn ? 'en' : 'bn';
  const [content, translated, ads] = await Promise.all([getContent(locale), getContent(other), getAds()]);
  const today = editionDay();
  const all = content.latest();
  const counts = countByDay(all);
  const available = Object.keys(counts).filter((d) => d <= today).sort();
  const first = available[0] ?? today;
  const { search } = query;
  // The plain address opens on today, or on the latest day with stories while today has none yet.
  const day = query.day ?? (search ? undefined : available.at(-1) ?? today);
  if (day && (day < first || day > today)) notFound();

  const base = day ? all.filter((a) => dhakaDay(a.publishedAt) === day) : all;
  const found = search?.q ? base.filter((a) => matchesHeadline(a, search.q)) : base;
  const sections = localizedCategories(locale)
    .map((c) => ({ slug: c.slug, name: c.name, count: found.filter((a) => a.category === c.slug).length }))
    .filter((c) => c.count);
  const section = search && sections.some((x) => x.slug === search.section) ? search.section : '';
  const filtered = section ? found.filter((a) => a.category === section) : found;
  const page = search ? Math.min(Math.max(1, search.page), Math.max(1, Math.ceil(filtered.length / PER_PAGE))) : 1;
  const visible = search ? filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE) : found;

  const anchor = day ?? today;
  const previous = day ? nearestDay(available, anchor, -1) : undefined;
  const next = day ? nearestDay(available, anchor, 1) : undefined;
  const here = new Set(all.map((a) => a.id));
  const elsewhere = day && !search ? translated.articles.filter((a) => dhakaDay(a.publishedAt) === day && !here.has(a.id)).length : 0;
  const searchBase = `/archive/search?${new URLSearchParams({ ...(search?.q ? { q: search.q } : { q: '' }), ...(day ? { day } : {}) })}`;
  const everywhere = `/archive/search?${new URLSearchParams({ q: search?.q ?? '' })}`;
  const heading = day ? formatLongDate(dayDate(day), locale) : bn ? 'সব তারিখ' : 'All dates';
  const calendar = { locale, days: counts, first, today, day };
  const dayLink = (target: string | undefined, forward: boolean) => target && (
    <Link className={`${s.btn} ${s.solid}`} href={`/archive/${target}`}>{!forward && <ChevronLeft size={16} aria-hidden />}{formatShortDay(target, locale)}{forward && <ChevronRight size={16} aria-hidden />}</Link>
  );
  const pager = (target: string | undefined, label: string, icon: React.ReactNode) => target
    ? <Link className={s.btn} href={`/archive/${target}`} aria-label={label}>{icon}</Link>
    : <span className={s.btn} aria-disabled="true">{icon}</span>;

  return (
    <div className={`container ${s.page}`}>
      <nav className={s.crumb} aria-label={bn ? 'অবস্থান' : 'Breadcrumb'}><Link href="/">{bn ? 'প্রচ্ছদ' : 'Home'}</Link> / <span aria-current="page">{bn ? 'আর্কাইভ' : 'Archive'}</span></nav>
      <h1 className={`headline ${s.title}`}>{bn ? 'আর্কাইভ' : 'Archive'}</h1>
      <DateBar key={`bar-${day}`} {...calendar} previous={previous} next={next} />
      <div className={s.columns}>
        <aside className={s.aside}>
          <DateSidebar key={`side-${day}`} {...calendar} />
          {ads.articleRail.campaignId && <div className={s.ad}><small>{bn ? 'বিজ্ঞাপন' : 'Advertisement'}</small><Advertisement ad={ads.articleRail} /></div>}
        </aside>
        <section>
          <form className={s.find} role="search" action={`${bn ? '/bn' : ''}/archive/search`}>
            <label htmlFor="archive-q">{bn ? 'শিরোনাম খুঁজুন' : 'Search headlines'}</label>
            <input id="archive-q" name="q" type="search" maxLength={100} defaultValue={search?.q ?? ''} key={search?.q} />
            {day && <input type="hidden" name="day" value={day} />}
            <button className={`${s.btn} ${s.solid}`}><Search size={16} aria-hidden />{bn ? 'খুঁজুন' : 'Search'}</button>
          </form>
          <div className={s.quick}>
            <Link className={s.btn} href={`/archive/${today}`}>{bn ? 'আজ' : 'Today'}</Link>
            <Link className={s.btn} href={everywhere} aria-current={!day ? 'true' : undefined}>{bn ? 'সব তারিখ' : 'All dates'}</Link>
          </div>
          <div className={s.dayHead} id="archive-day">
            <div>
              <h2 className="headline">{heading}</h2>
              <p>
                {filtered.length > 0 && storyCount(filtered.length, locale)}
                {search && day && found.length > 0 && <> · <Link href={everywhere}>{bn ? 'সব তারিখে খুঁজুন' : 'Search all dates'}</Link></>}
                {!day && <> {filtered.length > 0 && '· '}<Link href="/archive">{bn ? 'এক দিনে ফিরুন' : 'Back to one day'}</Link></>}
              </p>
            </div>
            {day && <div className={s.pager}>
              {pager(previous, bn ? 'আগের প্রকাশের দিন' : 'Previous available day', <ChevronLeft size={18} aria-hidden />)}
              {pager(next, bn ? 'পরের প্রকাশের দিন' : 'Next available day', <ChevronRight size={18} aria-hidden />)}
            </div>}
          </div>
          {found.length > 0 ? (
            <ArchiveList key={`${day}-${search?.q}`} locale={locale} stories={visible.map((a) => toStory(a, locale, !day))} sections={sections} total={found.length}
              linked={search && { section, page, base: searchBase }} />
          ) : search?.q ? (
            <div className={s.note}>
              <h3 className="headline">{bn ? 'কিছু পাওয়া যায়নি' : 'No matches'}</h3>
              <p>{bn ? 'ছোট শব্দ বা অন্য বানানে খুঁজে দেখুন।' : 'Try a shorter word or another spelling.'}</p>
              <div>
                {day && <Link className={`${s.btn} ${s.solid}`} href={everywhere}>{bn ? 'সব তারিখে খুঁজুন' : 'Search all dates'}</Link>}
                <Link className={s.btn} href={day ? `/archive/${day}` : '/archive'}>{bn ? 'অনুসন্ধান মুছুন' : 'Clear search'}</Link>
              </div>
            </div>
          ) : (
            <div className={s.note}>
              <h3 className="headline">{bn ? 'এই তারিখে কোনো সংবাদ নেই' : 'No stories on this date'}</h3>
              <p>{bn ? 'সংবাদ আছে এমন কাছের দিনে যান।' : 'Go to the nearest day with stories.'}</p>
              <div>{dayLink(previous, false)}{dayLink(next, true)}</div>
            </div>
          )}
          {elsewhere > 0 && (
            <div className={s.other}>
              <span>{bn ? `আরও ${storyCount(elsewhere, locale)} শুধু ইংরেজিতে আছে।` : `${elsewhere} more ${elsewhere === 1 ? 'story is' : 'stories are'} available only in Bangla.`}</span>
              <a className={s.btn} href={`${bn ? '/en' : '/bn'}/archive/${day}`} hrefLang={other} lang={other}>{bn ? 'View English stories' : 'বাংলা সংবাদ দেখুন'} <ArrowRight size={16} aria-hidden /></a>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
