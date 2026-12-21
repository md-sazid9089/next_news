'use client';

import { useState, type FormEvent } from 'react';
import { Copy, Check } from 'lucide-react';
import { labels, types } from '@/lib/websitePages';
import s from './Website.module.css';

export function CopyEmail({ email, bn }: { email: string; bn: boolean }) {
  const [state, set] = useState('');
  return <button className={s.copy} type="button" onClick={async () => {
    try { await navigator.clipboard.writeText(email); set('ok'); }
    catch { set('error'); }
  }}>{state === 'ok' ? <Check size={18}/> : <Copy size={18}/>}
    <span aria-live="polite">{state === 'ok' ? (bn ? 'কপি হয়েছে' : 'Copied') : state === 'error' ? (bn ? 'ইমেইলটি নির্বাচন করে কপি করুন' : 'Select the email to copy it manually') : (bn ? 'ইমেইল কপি করুন' : 'Copy email')}</span></button>;
}

const notices: Record<string, [string,string]> = {
  sent: ['Your message has been sent. Thank you.', 'আপনার বার্তা পাঠানো হয়েছে। ধন্যবাদ।'],
  saved: ['Your message is in the newsroom inbox, but email delivery failed. No need to resubmit.', 'বার্তাটি সংবাদকক্ষের ইনবক্সে জমা হয়েছে, তবে ইমেইল যায়নি। আবার পাঠাতে হবে না।'],
  limited: ['Too many attempts. Please wait 15 minutes.', 'অনেকবার চেষ্টা করেছেন। ১৫ মিনিট অপেক্ষা করুন।'],
  duplicate: ['We already received this message.', 'এই বার্তাটি ইতিমধ্যে পেয়েছি।'],
  invalid: ['Check the fields and use no more than six links.', 'তথ্য যাচাই করুন এবং ছয়টির বেশি লিংক দেবেন না।'],
  error: ['Unable to confirm receipt. Try again later or email us.', 'বার্তা প্রাপ্তি নিশ্চিত করা যায়নি। পরে চেষ্টা করুন অথবা ইমেইল করুন।'],
};

export function ContactForm({ bn, intro }: { bn: boolean; intro: string }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setStatus('');
    try {
      const res = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const { result } = await res.json();
      setStatus(notices[result] ? result : 'error');
      if (res.ok) form.reset();
    } catch { setStatus('error'); }
    finally { setBusy(false); }
  }
  return <form className={s.form} onSubmit={submit}>
    <h2>{bn ? 'বার্তা পাঠান' : 'Send us a message'}</h2><p>{intro}</p>
    <fieldset disabled={busy}>
      <input hidden name="website" autoComplete="off" tabIndex={-1}/>
      <label>{bn ? 'পুরো নাম' : 'Full name'}<input name="name" autoComplete="name" required maxLength={100}/></label>
      <label>{bn ? 'ইমেইল ঠিকানা' : 'Email address'}<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
      <label>{bn ? 'বিষয়বস্তু' : 'Enquiry type'}<select name="category">{types.map((v,i) => <option key={v} value={v}>{labels[bn?'bn':'en'][i]}</option>)}</select></label>
      <label>{bn ? 'বিষয়' : 'Subject'}<input name="subject" required maxLength={180}/></label>
      <label>{bn ? 'বার্তা' : 'Message'}<textarea name="message" required rows={6} maxLength={5000}/></label>
      <button type="submit">{busy ? (bn ? 'পাঠানো হচ্ছে…' : 'Sending…') : (bn ? 'বার্তা পাঠান' : 'Send message')}</button>
    </fieldset>
    <div role="status">{notices[status]?.[bn ? 1 : 0]}</div>
  </form>;
}
