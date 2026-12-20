import type { StaticPage } from '@/data/staticPages';
import type { Locale } from '../config';

const staticPageBn: Record<string, { title: string; paragraphs: string[] }> = {
  "about-us": { title: "আমাদের সম্পর্কে", paragraphs: ["The Next News একটি ডিজিটাল সংবাদ প্ল্যাটফর্ম, যা ইংরেজি ও বাংলায় সময়োপযোগী সংবাদ, গভীর বিশ্লেষণ এবং গুরুত্বপূর্ণ গল্প পৌঁছে দেয়।", "আমাদের সংবাদকক্ষ জাতীয় সংবাদ, রাজনীতি, ব্যবসা, খেলা, জীবনধারা, মতামত ও সংস্কৃতি কভার করে, এবং প্রতিটি সংবাদ ইংরেজি ও বাংলায় পাওয়া যায়।", "The Next News অন্য কোনো সংবাদ প্রতিষ্ঠানের সঙ্গে যুক্ত, অনুমোদিত বা সম্পর্কিত নয়।"] },
  "contact-us": { title: "যোগাযোগ", paragraphs: ["সংবাদের তথ্য, সংশোধন, বিজ্ঞাপন ও অন্যান্য প্রয়োজনে আমাদের ইমেইল করুন অথবা আমাদের অফিশিয়াল সামাজিক মাধ্যম পেজে বার্তা পাঠান।"] },
  "comment-policy": { title: "মন্তব্য নীতি", paragraphs: ["পাঠকদের আলোচনা ভদ্র ও প্রাসঙ্গিক রাখতে এবং ব্যক্তিগত আক্রমণ, ঘৃণাস্পদ ভাষা ও ভুল তথ্য এড়াতে অনুরোধ করা হচ্ছে।", "পাঠকদের মন্তব্য বর্তমানে চালু নেই।"] },
  "apps": { title: "অ্যাপস", paragraphs: ["The Next News মোবাইল অ্যাপ শিগগিরই আসছে।"] },
  "archive": { title: "আর্কাইভ", paragraphs: ["তারিখভিত্তিক আর্কাইভ শিগগিরই আসছে। আমাদের সংবাদ দেখতে আজকের সংবাদ বা অনুসন্ধান ব্যবহার করুন।"] },
  "advertisement": { title: "বিজ্ঞাপন", paragraphs: ["The Next News-এ ৩০০×২৫০ সাইডবার ইউনিট এবং পূর্ণ-প্রস্থ ব্যানারে বিজ্ঞাপন দেওয়া যায়।", "বর্তমানে দেখানো কিছু বিজ্ঞাপন নমুনা ডিজাইন, যা কোনো বাস্তব ব্যবসা বা অফারের প্রতিনিধিত্ব করে না।"] },
  "conference-hall": { title: "কনফারেন্স হল", paragraphs: ["কনফারেন্স হল বুকিং শিগগিরই আসছে।"] },
  "e-paper": { title: "ই-পেপার", paragraphs: ["The Next News ই-পেপার শিগগিরই আসছে।"] },
  "bangla": { title: "বাংলা সংস্করণ", paragraphs: ["পুরো সাইটটি বাংলায় পড়া যায়। ন্যাভিগেশন বারের বাংলা/English বোতাম দিয়ে যেকোনো সময় ভাষা বদলান।"] },
  "account": { title: "অ্যাকাউন্ট", paragraphs: ["পাঠক অ্যাকাউন্ট ও সাবস্ক্রিপশন শিগগিরই আসছে।"] },
  "privacy-policy": { title: "গোপনীয়তা নীতি", paragraphs: ["আপনার পছন্দের ভাষা মনে রাখতে The Next News একটি কুকি ব্যবহার করে। পাঠক অ্যাকাউন্ট, মন্তব্য ও সাবস্ক্রিপশন বর্তমানে চালু নেই, তাই আমরা পাঠকদের কাছে ব্যক্তিগত তথ্য চাই না।"] },
};

export function localizeStaticPage(page: StaticPage, locale: Locale): StaticPage {
  if (locale !== 'bn') return page;
  const bn = staticPageBn[page.slug];
  return bn ? { ...page, title: bn.title, paragraphs: bn.paragraphs } : page;
}
