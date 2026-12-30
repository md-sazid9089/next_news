'use client';

import { useState } from 'react';
import Link from '@/components/i18n/LocaleLink';
import { SmartImage } from '@/components/common/SmartImage';
import type { Locale } from '@/i18n/config';
import { localizeDigits } from '@/i18n/format';
import { pageNumbers } from '@/lib/archive';
import { PER_PAGE } from './labels';
import s from './Archive.module.css';

export interface ArchiveStory {
  id: string;
  href: string;
  headline: string;
  prefix?: string;
  summary: string;
  category: string;
  section: string;
  iso: string;
  time: string;
  date?: string;
  image: { src: string; position?: string };
}

interface Props {
  locale: Locale;
  /** One day: every story, filtered and paged here. Search results: only the current page, with links for the rest. */
  stories: ArchiveStory[];
  sections: { slug: string; name: string; count: number }[];
  total: number;
  linked?: { section: string; page: number; base: string };
}

const linkTo = (base: string, section: string, page: number) =>
  `${base}${section ? `&section=${section}` : ''}${page > 1 ? `&page=${page}` : ''}`;

export function ArchiveList({ locale, stories, sections, total, linked }: Props) {
  const bn = locale === 'bn';
  const [chosen, setChosen] = useState('');
  const [current, setCurrent] = useState(1);
  const section = linked ? linked.section : chosen;
  const page = linked ? linked.page : current;
  const list = linked || !section ? stories : stories.filter((a) => a.category === section);
  const matched = linked ? (sections.find((x) => x.slug === section)?.count ?? total) : list.length;
  const pages = Math.ceil(matched / PER_PAGE);
  const shown = linked ? stories : list.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const sectionButton = (slug: string, name: string, count: number) => {
    const label = <>{name} <span>{localizeDigits(count, locale)}</span></>;
    return linked
      ? <Link key={slug} href={linkTo(linked.base, slug, 1)} scroll={false} aria-current={slug === section ? 'true' : undefined}>{label}</Link>
      : <button key={slug} type="button" aria-pressed={slug === section} onClick={() => { setChosen(slug); setCurrent(1); }}>{label}</button>;
  };
  const pageButton = (key: string, n: number, label: string, disabled = false) => {
    if (disabled) return <span key={key} className={s.btn} aria-disabled="true">{label}</span>;
    const props = { className: s.btn, 'aria-current': n === page && key.startsWith('p') ? ('page' as const) : undefined };
    return linked
      ? <Link key={key} {...props} href={linkTo(linked.base, section, n)}>{label}</Link>
      : <button key={key} type="button" {...props} onClick={() => { setCurrent(n); document.getElementById('archive-day')?.scrollIntoView(); }}>{label}</button>;
  };

  return (
    <>
      <div className={s.sections} role="group" aria-label={bn ? 'বিভাগ অনুযায়ী বাছাই' : 'Filter by section'}>
        {sectionButton('', bn ? 'সব বিভাগ' : 'All sections', total)}
        {sections.map((x) => sectionButton(x.slug, x.name, x.count))}
      </div>
      {shown.map((a) => (
        <article key={a.id} className={s.item} data-testid="archive-story">
          <time dateTime={a.iso}>{a.date && <>{a.date}<br /></>}{a.time}</time>
          <div>
            <h3 className="headline"><Link href={a.href}>{a.prefix && <><span className={s.prefix}>{a.prefix}</span> / </>}{a.headline}</Link></h3>
            <p className={s.summary}>{a.summary}</p>
            <p className="meta">{a.section}</p>
          </div>
          <Link href={a.href} tabIndex={-1} aria-hidden="true" className={s.photo}>
            <SmartImage src={a.image.src} alt="" fill sizes="(max-width: 640px) 88px, 180px" style={{ objectFit: 'cover', objectPosition: a.image.position }} />
          </Link>
        </article>
      ))}
      {pages > 1 && (
        <nav className={s.pages} aria-label={bn ? 'ফলাফলের পৃষ্ঠা' : 'Result pages'}>
          {pageButton('prev', page - 1, bn ? 'আগের পৃষ্ঠা' : 'Previous', page <= 1)}
          {pageNumbers(page, pages).map((n, i) => (n ? pageButton(`p${n}`, n, localizeDigits(n, locale)) : <span key={`gap${i}`} className={s.gap}>…</span>))}
          {pageButton('next', page + 1, bn ? 'পরের পৃষ্ঠা' : 'Next', page >= pages)}
        </nav>
      )}
    </>
  );
}
