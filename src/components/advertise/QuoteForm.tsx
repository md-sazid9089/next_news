'use client';

import { createContext, useContext, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import type { Locale } from '@/i18n/config';
import { PLACEMENT_KEYS, PLACEMENT_NAMES, cleanPhone, isPlacement, type PlacementKey } from '@/lib/adPlacements';
import s from './Advertise.module.css';

export type Device = 'mobile' | 'desktop';
interface State {
  /** The position shown in the preview. */
  placement: PlacementKey;
  /** The one in the form; empty when the advertiser is not sure. */
  wanted: PlacementKey | '';
  choose: (key: PlacementKey | '') => void;
  device: Device;
  setDevice: (device: Device) => void;
  ask: () => void;
}
const Context = createContext<State | null>(null);
export function useAdvertise(): State {
  const state = useContext(Context);
  if (!state) throw new Error('useAdvertise must be used inside AdvertiseProvider');
  return state;
}

const NARROW = '(max-width: 749px)';
const watch = (changed: () => void) => { const m = window.matchMedia(NARROW); m.addEventListener('change', changed); return () => m.removeEventListener('change', changed); };

export function AdvertiseProvider({ children }: { children: ReactNode }) {
  const [wanted, setWanted] = useState<PlacementKey | ''>('campaign');
  const [placement, setPlacement] = useState<PlacementKey>('campaign');
  const [picked, setDevice] = useState<Device | null>(null);
  const narrow = useSyncExternalStore(watch, () => window.matchMedia(NARROW).matches, () => false);
  const choose = (key: PlacementKey | '') => { setWanted(key); if (key) setPlacement(key); };
  const ask = () => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('enquiry-form')?.scrollIntoView({ behavior: calm ? 'instant' : 'smooth' });
    document.getElementById('quote-name')?.focus({ preventScroll: true });
  };
  return <Context.Provider value={{ placement, wanted, choose, device: picked ?? (narrow ? 'mobile' : 'desktop'), setDevice, ask }}>{children}</Context.Provider>;
}

export function QuoteLink({ children }: { children: ReactNode }) {
  const { ask } = useAdvertise();
  return <a className={s.solid} href="#enquiry" onClick={(e) => { e.preventDefault(); ask(); }}>{children}</a>;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Problems = Partial<Record<'name' | 'contact' | 'message', string>>;

export function QuoteForm({ locale }: { locale: Locale }) {
  const t = (en: string, bn: string) => (locale === 'bn' ? bn : en);
  const { wanted, choose } = useAdvertise();
  const [problems, setProblems] = useState<Problems>({});
  const [state, setState] = useState<'' | 'busy' | 'sent' | 'error' | 'limited' | 'invalid'>('');
  const done = useRef<HTMLDivElement>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? '').trim();
    const contact = value('contact');
    const phone = cleanPhone(contact);
    const found: Problems = {
      ...(!value('name') && { name: t('Enter your name or business.', 'আপনার বা প্রতিষ্ঠানের নাম লিখুন।') }),
      ...(!phone && !EMAIL.test(contact) && { contact: t('Enter a valid email or phone.', 'সঠিক ইমেইল বা ফোন নম্বর দিন।') }),
      ...(!value('message') && { message: t('Write a few words about your campaign.', 'আপনার প্রচারণা সম্পর্কে কিছু লিখুন।') }),
    };
    setProblems(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`quote-${first}`)?.focus(); return; }
    setState('busy');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'advertising', subject: `Advertising enquiry: ${wanted ? PLACEMENT_NAMES[wanted].en : 'placement not chosen'}`, name: value('name'), message: value('message'),
          email: phone ? '' : contact, phone, placement: wanted, dates: value('dates'), lang: locale, website: value('website'),
        }),
      });
      const { result } = await res.json() as { result?: string };
      // "saved" means it is in the newsroom inbox although the email notice failed; "duplicate" that it already was.
      if (result === 'sent' || result === 'saved' || result === 'duplicate') {
        setState('sent');
        requestAnimationFrame(() => done.current?.focus());
      } else setState(result === 'limited' || result === 'invalid' ? result : 'error');
    } catch {
      setState('error');
    }
  }

  if (state === 'sent') return (
    <div className={s.done} id="enquiry-form" role="status" tabIndex={-1} ref={done}>
      <h2 className="headline">{t('Enquiry received', 'বার্তা পেয়েছি')}</h2>
      <p><b>{t('This is not a booking.', 'বুকিং এখনো নিশ্চিত হয়নি।')}</b> {t('We will reply with the price and free dates.', 'দর ও খালি তারিখ জানিয়ে উত্তর দেব।')}</p>
      <button type="button" className={s.outline} onClick={() => setState('')}>{t('Send another enquiry', 'আরেকটি বার্তা পাঠান')}</button>
    </div>
  );
  const field = (name: keyof Problems) => ({ id: `quote-${name}`, name, 'aria-invalid': problems[name] ? true : undefined, 'aria-describedby': problems[name] ? `quote-${name}-error` : undefined });
  const error = (name: keyof Problems) => problems[name] && <em id={`quote-${name}-error`}>{problems[name]}</em>;
  return (
    <form className={s.form} id="enquiry-form" noValidate onSubmit={submit} aria-busy={state === 'busy'}>
      <h2 className="headline">{t('Request a quote', 'দর জানতে যোগাযোগ করুন')}</h2>
      {(state === 'error' || state === 'limited' || state === 'invalid') && <p className={s.bad} role="alert">{
        state === 'limited' ? t('Too many attempts. Please wait 15 minutes.', 'অনেকবার চেষ্টা করেছেন। ১৫ মিনিট অপেক্ষা করুন।')
          : state === 'invalid' ? t('Check the fields and use no more than six links.', 'তথ্য যাচাই করুন এবং ছয়টির বেশি লিংক দেবেন না।')
            : t('Could not send. Your text is still here. Try again, or email us.', 'পাঠানো যায়নি। আপনার লেখা মুছে যায়নি। আবার চেষ্টা করুন বা ইমেইল করুন।')}</p>}
      <input hidden name="website" autoComplete="off" tabIndex={-1} />
      <label className={s.wide}>{t('Placement', 'বিজ্ঞাপনের স্থান')}
        <select value={wanted} onChange={(e) => choose(isPlacement(e.target.value) ? e.target.value : '')}>
          {PLACEMENT_KEYS.map((k) => <option key={k} value={k}>{PLACEMENT_NAMES[k][locale]}</option>)}
          <option value="">{t('Not sure', 'এখনো ঠিক করিনি')}</option>
        </select>
      </label>
      <label>{t('Name or business', 'নাম বা প্রতিষ্ঠানের নাম')}<input {...field('name')} autoComplete="organization" maxLength={100} />{error('name')}</label>
      <label>{t('Email or phone', 'ইমেইল বা ফোন')}<input {...field('contact')} autoComplete="email" maxLength={254} />{error('contact')}</label>
      <label className={s.wide}>{t('Tell us about your campaign', 'আপনার প্রচারণা সম্পর্কে লিখুন')}<textarea {...field('message')} rows={4} maxLength={5000} />{error('message')}</label>
      <label className={s.wide}>{t('Preferred dates', 'পছন্দের তারিখ')} <span>{t('(optional)', '(ঐচ্ছিক)')}</span><input name="dates" maxLength={120} placeholder={t('For example, 10 to 24 January', 'যেমন, ১০ থেকে ২৪ জানুয়ারি')} /></label>
      <button className={s.send} disabled={state === 'busy'}>{state === 'busy' ? t('Sending…', 'পাঠানো হচ্ছে…') : t('Send enquiry', 'বার্তা পাঠান')}</button>
      <p className={s.wide}>{t('We’ll use these details to answer your enquiry.', 'আপনার প্রশ্নের উত্তর দিতে এই তথ্য ব্যবহার করব।')}</p>
    </form>
  );
}
