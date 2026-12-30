import Link from '@/components/i18n/LocaleLink';
import { CopyEmail } from '@/components/pages/ContactForm';
import type { Locale } from '@/i18n/config';
import { getContent } from '@/lib/content';
import { getPublicContact } from '@/lib/siteSettings';
import type { Article } from '@/types/article';
import { AdvertiseProvider, QuoteForm, QuoteLink } from './QuoteForm';
import { Placements } from './Placements';
import type { SampleStory } from './Preview';
import s from './Advertise.module.css';

const REPORT = {
  en: [['Placement and dates', 'Where and when it ran'], ['Views', 'Times the ad was shown'], ['Clicks', 'Times readers opened your link'], ['Video plays and completions', 'Video ads only']],
  bn: [['স্থান ও তারিখ', 'কোথায় ও কবে চলেছে'], ['দেখা', 'বিজ্ঞাপন কতবার দেখানো হয়েছে'], ['ক্লিক', 'পাঠক কতবার আপনার লিংক খুলেছেন'], ['ভিডিও চালু ও সম্পূর্ণ দেখা', 'শুধু ভিডিও বিজ্ঞাপনে']],
};
const POLICY = {
  en: [
    ['Every ad is labelled', 'Readers see “Advertisement” or “Sponsored” with the ad.'],
    ['News stays independent', 'Advertisers do not choose, see or change our news stories.'],
    ['What we refuse', 'Tobacco, betting and gambling, fake offers, impersonation and cures without proof.'],
    ['What needs a review first', 'Political, investment, medicine and health ads, and ads aimed at children. We may decline them.'],
  ],
  bn: [
    ['প্রতিটি বিজ্ঞাপন চিহ্নিত থাকে', 'বিজ্ঞাপনের সঙ্গে “বিজ্ঞাপন” বা “স্পনসরড” লেখা থাকে।'],
    ['সংবাদ স্বাধীন থাকে', 'বিজ্ঞাপনদাতারা সংবাদ বাছাই, আগাম দেখা বা বদলানোর সুযোগ পান না।'],
    ['যা নেওয়া হয় না', 'তামাক, বাজি ও জুয়া, ভুয়া অফার, ছদ্মপরিচয় এবং প্রমাণ ছাড়া রোগ সারানোর দাবি।'],
    ['যা আগে যাচাই করা হয়', 'রাজনৈতিক, বিনিয়োগ, ওষুধ ও স্বাস্থ্যবিষয়ক এবং শিশুদের লক্ষ্য করে তৈরি বিজ্ঞাপন। আমরা এগুলো ফিরিয়ে দিতে পারি।'],
  ],
};
const QUESTIONS = {
  en: [
    ['What does it cost?', 'The price depends on the placement and dates. We send it in writing before you decide.'],
    ['Will Bangla and English readers see it?', 'Yes. The same ad appears on both editions.'],
    ['I have no artwork yet', 'Send the enquiry first. We ask for the file after you accept the price.'],
  ],
  bn: [
    ['খরচ কত?', 'স্থান ও তারিখের ওপর দর নির্ভর করে। আপনার সিদ্ধান্তের আগেই লিখিতভাবে জানাই।'],
    ['বাংলা ও ইংরেজি পাঠক কি দেখবেন?', 'হ্যাঁ। একই বিজ্ঞাপন দুই সংস্করণেই দেখা যায়।'],
    ['বিজ্ঞাপনের ফাইল তৈরি নেই', 'আগে যোগাযোগ করুন। দর মেনে নেওয়ার পর ফাইল চাইব।'],
  ],
};

const sample = (a: Article): SampleStory => ({ headline: a.headline, src: a.image.src, position: a.image.position });

export async function AdvertisePage({ locale }: { locale: Locale }) {
  const bn = locale === 'bn';
  const [content, contact] = await Promise.all([getContent(locale), getPublicContact()]);
  const lead = content.home.lead;
  // The preview shows today's stories around the ad positions.
  const stories = [...(lead ? [lead] : []), ...content.latest().filter((a) => a.id !== lead?.id)].slice(0, 12).map(sample);
  return (
    <div className={`container ${s.page}`}>
      <AdvertiseProvider>
        <nav className={s.crumb} aria-label={bn ? 'অবস্থান' : 'Breadcrumb'}><Link href="/">{bn ? 'প্রচ্ছদ' : 'Home'}</Link> / <span aria-current="page">{bn ? 'বিজ্ঞাপন দিন' : 'Advertise with us'}</span></nav>
        <div className={s.intro}>
          <div>
            <h1 className="headline">{bn ? 'বিজ্ঞাপন দিন' : 'Advertise with us'}</h1>
            <p className={s.lead}>{bn ? 'বিজ্ঞাপন কোথায় দেখা যাবে ও কী ফাইল লাগবে তা দেখুন, তারপর দর জেনে নিন।' : 'See where your ad appears, what file to prepare, and ask for a price.'}</p>
          </div>
          <QuoteLink>{bn ? 'দর জানতে যোগাযোগ করুন' : 'Request a quote'}</QuoteLink>
        </div>
        <Placements locale={locale} stories={stories} />
        <section className={`${s.rule} ${s.two}`}>
          <div>
            <h2 className="headline">{bn ? 'প্রতিবেদনে যা থাকবে' : 'What we report'}</h2>
            <p>{bn ? 'প্রচারণা শেষে আমাদের নিজস্ব ব্যবস্থায় গোনা সংখ্যা পাঠাই। কতবার দেখা হবে বা কত বিক্রি হবে, তার প্রতিশ্রুতি দিই না।' : 'After your campaign we send the numbers counted by our own system. We do not promise a number of views or sales.'}</p>
          </div>
          <table className={s.report}>
            <caption>{bn ? 'প্রতিবেদনের বিষয়' : 'What the report covers'}</caption>
            <tbody>{REPORT[locale].map(([name, text]) => <tr key={name}><th scope="row">{name}</th><td>{text}</td></tr>)}</tbody>
          </table>
        </section>
        <section className={s.rule}>
          <h2 className="headline">{bn ? 'বিজ্ঞাপন নীতি' : 'Our advertising policy'}</h2>
          <div className={s.policy}>{POLICY[locale].map(([name, text]) => <div key={name}><h3 className="headline">{name}</h3><p>{text}</p></div>)}</div>
        </section>
        <section className={s.enquiry} id="enquiry">
          <div>
            <h2 className="headline">{bn ? 'জিজ্ঞাসা' : 'Questions'}</h2>
            <dl>{QUESTIONS[locale].map(([name, text]) => <div key={name}><dt className="headline">{name}</dt><dd>{text}</dd></div>)}</dl>
            {contact.email && <div className={s.email}><p>{bn ? 'অথবা ইমেইল করুন' : 'Or email us'}</p><a href={`mailto:${contact.email}`}>{contact.email}</a><CopyEmail email={contact.email} bn={bn} /></div>}
          </div>
          <QuoteForm locale={locale} />
        </section>
      </AdvertiseProvider>
    </div>
  );
}
