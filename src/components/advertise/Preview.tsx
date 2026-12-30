'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';
import { SmartImage } from '@/components/common/SmartImage';
import type { Locale } from '@/i18n/config';
import { localizeDigits } from '@/i18n/format';
import { PLACEMENT_GROUPS, PLACEMENT_NAMES, type PlacementKey } from '@/lib/adPlacements';
import type { Device } from './QuoteForm';
import s from './Advertise.module.css';

export interface SampleStory { headline: string; src: string; position?: string }

interface Props { locale: Locale; device: Device; placement: PlacementKey; stories: SampleStory[]; onChoose: (key: PlacementKey) => void; onDevice: (device: Device) => void }

const RATIO: Record<PlacementKey, string> = { campaign: '1520/100', rail: '300/250', spot: '300/250', article: '300/250', multi: '1600/272', pvideo: '16/9', svideo: '16/9' };

/** A small page with every advertising position in its real place and shape. */
export function Preview({ locale, device, placement, stories, onChoose, onDevice }: Props) {
  const bn = locale === 'bn';
  const phone = device === 'mobile';
  const story = (i: number) => stories[i % stories.length];
  const picture = (i: number) => {
    const x = story(i);
    return <div className={s.photo}>{x?.src && <SmartImage src={x.src} alt="" fill sizes="320px" style={{ objectFit: 'cover', objectPosition: x.position }} />}</div>;
  };
  const row = (i: number) => <div className={s.row} key={`r${i}`}>{picture(i)}<span className="headline">{story(i)?.headline}</span></div>;
  const card = (i: number) => <div className={s.stack} key={`c${i}`}>{picture(i)}<span className="headline">{story(i)?.headline}</span></div>;
  const lead = <><div className={s.big}>{picture(0)}</div><span className={`headline ${s.large}`}>{story(0)?.headline}</span></>;
  const title = (en: string, b: string) => <h4 className="headline">{bn ? b : en}</h4>;
  const slot = (key: PlacementKey, n?: number): ReactNode => {
    const on = key === placement;
    const group = PLACEMENT_GROUPS.findIndex((g) => g.keys.includes(key)) + 1;
    return (
      <button key={`${key}${n ?? ''}`} type="button" tabIndex={-1} className={s.slot} data-on={on ? '' : undefined} data-slot={key} style={{ aspectRatio: phone && key === 'campaign' ? '732/196' : RATIO[key] }} onClick={() => onChoose(key)}>
        <b>{localizeDigits(group, locale)}{n ? `.${localizeDigits(n, locale)}` : ''}</b>{PLACEMENT_NAMES[key][locale]}{on && <span>{bn ? 'নমুনা অবস্থান' : 'Sample placement'}</span>}
      </button>
    );
  };
  const page = (children: ReactNode) => (
    <div className={`${s.mini} ${phone ? s.phone : ''}`} lang={locale}>
      <div className={s.miniTop}><Image src="/branding/tnn-logo-dark.png" alt="" width={1200} height={236} sizes="200px" /></div>
      {children}
    </div>
  );

  if (placement === 'article') {
    if (phone) return (
      <div className={s.none}>
        <h3 className="headline">{bn ? 'শুধু ডেস্কটপে' : 'Desktop only'}</h3>
        <p>{bn ? 'এই জায়গাটি মোবাইলে দেখা যায় না।' : 'This position is not shown on phones.'}</p>
        <button type="button" className={s.solid} onClick={() => onDevice('desktop')}>{bn ? 'ডেস্কটপে দেখুন' : 'Preview on desktop'}</button>
      </div>
    );
    return page(<div className={s.article}>
      <div className={s.stack}>{title('Latest', 'সর্বশেষ')}{[1, 2, 3].map(row)}</div>
      <div className={s.stack}><span className={`headline ${s.large}`}>{story(0)?.headline}</span>{picture(0)}<div className={s.text} /></div>
      <div className={s.stack}>{slot('article')}{title('Related', 'সম্পর্কিত')}{[4, 5].map(row)}</div>
    </div>);
  }
  if (phone) return page(<>
    {lead}{[1, 2, 3].map(row)}
    {[1, 2, 3].map((n) => slot('rail', n))}
    {slot('campaign')}
    {title('Spotlight', 'স্পটলাইট')}{[4, 5].map(row)}{slot('svideo')}{slot('spot', 1)}{slot('spot', 2)}{slot('pvideo')}
    {title('Next Multimedia', 'নেক্সট মাল্টিমিডিয়া')}{slot('multi')}{card(6)}
  </>);
  return page(<>
    <div className={s.front}>
      <div className={s.stack}>{[1, 2, 3, 4].map(row)}</div>
      <div className={s.stack}>{lead}<div className={s.pair}>{card(5)}{card(6)}</div></div>
      <div className={s.stack}>{[7, 8, 9].map(card)}</div>
      <div className={s.stack}>{[1, 2, 3].map((n) => slot('rail', n))}</div>
    </div>
    {slot('campaign')}
    {title('Spotlight', 'স্পটলাইট')}
    <div className={s.spotlight}><div className={s.stack}>{card(10)}{row(11)}</div><div className={s.stack}>{card(1)}{row(2)}</div><div className={s.stack}>{slot('svideo')}{slot('spot', 1)}{slot('spot', 2)}</div></div>
    {slot('pvideo')}
    {title('Next Multimedia', 'নেক্সট মাল্টিমিডিয়া')}{slot('multi')}
    <div className={s.three}>{[3, 4, 5].map(card)}</div>
  </>);
}
