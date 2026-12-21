import Image from 'next/image';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from '@/components/i18n/LocaleLink';
import type { Locale } from '@/i18n/config';
import { getPublicContact, websitePages } from '@/lib/siteSettings';
import { ContactForm, CopyEmail } from './ContactForm';
import s from './Website.module.css';

export async function Website({ locale, about, title }: { locale: Locale; about: boolean; title: string }) {
  const bn = locale === 'bn';
  const [pages, contact] = await Promise.all([websitePages(), getPublicContact()]);
  const c = pages[locale];
  return <article className={s.page}>
    <nav aria-label={bn ? 'অবস্থান' : 'Breadcrumb'}><Link href="/">{bn ? 'প্রচ্ছদ' : 'Home'}</Link> / <span aria-current="page">{title}</span></nav>
    <h1>{about ? (bn ? 'দ্য নেক্সট নিউজ সম্পর্কে' : 'About The Next News') : title}</h1>
    {about ? <>
      <div className={s.intro}>
        <div><h2>{c.introduction}</h2><p>{c.summary}</p>{c.newsroom && <p>{c.newsroom}</p>}</div>
        <Image src="/images/dhaka.png" alt={bn ? 'ঢাকার আকাশরেখা ও নদী' : 'Dhaka skyline and river'} width={1300} height={620} loading="eager"/>
      </div>
      <section className={s.rule}><h2>{bn ? 'আমাদের সংবাদ বিভাগ' : 'What we cover'}</h2>
        <div className={s.links}>{['news','business','sports','opinion','culture','lifestyle'].map((slug,i) =>
          <Link key={slug} href={'/' + slug}>{(bn ? ['সংবাদ','ব্যবসা','খেলা','মতামত','সংস্কৃতি','জীবনধারা'] : ['News','Business','Sports','Opinion','Culture','Lifestyle'])[i]} <ArrowUpRight size={21}/></Link>)}</div>
      </section>
      <section className={s.rule}><h2>{bn ? 'সম্পাদনার মানদণ্ড' : 'Our editorial standards'}</h2>
        <div className={s.standards}>{[c.accuracy,c.fairness,c.corrections].map((v,i) => <div key={i}><h3>{(bn ? ['নির্ভুলতা','ন্যায্যতা','সংশোধন'] : ['Accuracy','Fairness','Corrections'])[i]}</h3><p>{v}</p></div>)}</div>
      </section>
      <div className={s.actions}><Link href="/contact-us">{bn ? 'সংবাদকক্ষে যোগাযোগ' : 'Contact the newsroom'} <ArrowRight/></Link><Link href="/advertisement">{bn ? 'বিজ্ঞাপন দিন' : 'Advertise with us'} <ArrowRight/></Link></div>
    </> : <div className={s.grid}>
      <div className={s.details}>
        <section><h2>{bn ? 'যোগাযোগ করুন' : 'Get in touch'}</h2><p>{c.contact}</p>
          {contact.email && <><a className={s.email} href={'mailto:' + contact.email}>{contact.email}</a><CopyEmail email={contact.email} bn={bn}/></>}
        </section>
        <section><h3>{bn ? 'সংবাদের তথ্য' : 'News tips'}</h3><p>{c.tips}</p></section>
        <section><h3>{bn ? 'সংশোধন' : 'Corrections'}</h3><p>{c.report}</p></section>
        {(contact.facebook || contact.x) && <section><h2>{bn ? 'অনুসরণ করুন' : 'Follow us'}</h2>
          <div className={s.social}>{contact.facebook && <a href={contact.facebook}><b aria-hidden="true">f</b>{bn ? 'ফেসবুক' : 'Facebook'}</a>}
          {contact.x && <a href={contact.x}><span aria-hidden="true">𝕏</span>{bn ? 'এক্স' : 'X'}</a>}</div></section>}
      </div>
      <ContactForm bn={bn} intro={c.form}/>
    </div>}
  </article>;
}
