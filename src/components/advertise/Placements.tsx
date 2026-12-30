'use client';

import { useEffect, useRef } from 'react';
import type { Locale } from '@/i18n/config';
import { localizeDigits } from '@/i18n/format';
import { PLACEMENT_GROUPS, PLACEMENT_NAMES } from '@/lib/adPlacements';
import { Preview, type SampleStory } from './Preview';
import { useAdvertise } from './QuoteForm';
import s from './Advertise.module.css';

/** The list of positions beside a small version of the page that shows where each one is. */
export function Placements({ locale, stories }: { locale: Locale; stories: SampleStory[] }) {
  const bn = locale === 'bn';
  const { placement, choose, device, setDevice, ask } = useAdvertise();
  const frame = useRef<HTMLDivElement>(null);
  const shown = useRef('');
  useEffect(() => {
    const box = frame.current;
    const slot = box?.querySelector<HTMLElement>('[data-on]');
    if (!box || !slot) return;
    const top = box.scrollTop + slot.getBoundingClientRect().top - box.getBoundingClientRect().top - 90;
    // Only the frame scrolls; the page itself stays where the reader is.
    const calm = shown.current !== device || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ top: Math.max(0, top), behavior: calm ? 'instant' : 'smooth' });
    shown.current = device;
  }, [placement, device]);

  return (
    <section className={s.rule}>
      <div className={s.head}>
        <h2 className="headline">{bn ? 'বিজ্ঞাপনের স্থান বাছুন' : 'Choose a placement'}</h2>
        <div className={s.device} role="group" aria-label={bn ? 'ডিভাইস' : 'Device'}>
          <button type="button" aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>{bn ? 'মোবাইল' : 'Mobile'}</button>
          <button type="button" aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>{bn ? 'ডেস্কটপ' : 'Desktop'}</button>
        </div>
      </div>
      <div className={s.explorer}>
        <ol className={s.list}>
          {PLACEMENT_GROUPS.map((g, i) => {
            const on = g.keys.includes(placement);
            const only = on && placement === 'article' && device === 'mobile';
            return (
              <li key={g.name.en} data-open={on ? '' : undefined}>
                <button type="button" className={s.item} aria-expanded={on} onClick={() => choose(on ? placement : g.keys[0]!)}>
                  <i>{localizeDigits(i + 1, locale)}</i><span className="headline">{g.name[locale]}</span><small>{g.size[device]}</small>
                </button>
                {on && (
                  <div className={s.details}>
                    <p>{g.where[locale]}</p>
                    {g.keys.length > 1 && <div className={s.variants} role="group" aria-label={bn ? 'বিজ্ঞাপনের স্থান' : 'Placement'}>{g.keys.map((k) => <button key={k} type="button" aria-pressed={k === placement} onClick={() => choose(k)}>{PLACEMENT_NAMES[k][locale]}</button>)}</div>}
                    <h3>{bn ? 'বিজ্ঞাপনের ফাইলের শর্ত' : 'Artwork requirements'}</h3>
                    <dl>
                      <dt>{bn ? 'মাপ' : 'Size'}</dt><dd>{only ? (bn ? 'শুধু ডেস্কটপে: ' : 'Desktop only: ') : ''}{g.size[device]} px{g.keys.includes('pvideo') && ' (16:9)'}</dd>
                      <dt>{bn ? 'ফাইল' : 'File'}</dt><dd>{g.file[locale]}</dd>
                      <dt>{bn ? 'ফাইলের আকার' : 'File size'}</dt><dd>{g.weight[device][locale]}</dd>
                    </dl>
                    <p>{g.advice[locale]}</p>
                    <button type="button" className={s.solid} onClick={ask}>{bn ? 'এই জায়গার দর জানতে চান' : 'Request a quote for this'}</button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div className={s.frame} ref={frame} tabIndex={0} role="region" aria-label={bn ? 'বিজ্ঞাপনের জায়গাসহ নমুনা পাতা' : 'Sample page with ad placements'}>
          <Preview locale={locale} device={device} placement={placement} stories={stories} onChoose={choose} onDevice={setDevice} />
        </div>
      </div>
    </section>
  );
}
