export const types = ['general', 'tips', 'corrections', 'advertising', 'technical', 'feedback'] as const;
export const labels = {
  en: ['General enquiry', 'News tips', 'Corrections', 'Advertising', 'Technical support', 'Feedback'],
  bn: ['সাধারণ জিজ্ঞাসা', 'সংবাদের তথ্য', 'সংশোধন', 'বিজ্ঞাপন', 'কারিগরি সহায়তা', 'মতামত'],
};
export const defaults = {
  en: {
    introduction: 'The Next News covers Bangladesh and the world in English and Bangla.',
    summary: 'Explore breaking news, analysis, opinion and culture.',
    newsroom: '',
    accuracy: 'Questions about a fact or figure? Send the article link and the source you’re comparing it with.',
    fairness: 'Is a perspective missing from a story? Share the context and tell us who else we should hear from.',
    corrections: 'To flag an error, identify the passage and explain what needs correcting.',
    contact: 'For newsroom queries, partnerships or general enquiries, email us or use the form.',
    tips: 'Have a story idea? Tell us what happened, where and when. Leave out sensitive personal details.',
    report: 'Spotted an error? Include the article link, a brief description and any supporting sources.',
    form: 'Use the form below to get in touch with our team.',
  },
  bn: {
    introduction: 'দ্য নেক্সট নিউজে পড়ুন বাংলাদেশ ও বিশ্বের খবর, বাংলা ও ইংরেজিতে।',
    summary: 'সর্বশেষ সংবাদ, বিশ্লেষণ, মতামত ও সংস্কৃতির খবর জানুন।',
    newsroom: '',
    accuracy: 'কোনো তথ্য বা পরিসংখ্যান নিয়ে প্রশ্ন আছে? প্রতিবেদনের লিংক ও আপনার তথ্যসূত্র পাঠান।',
    fairness: 'কোনো গুরুত্বপূর্ণ দৃষ্টিভঙ্গি বাদ পড়েছে? প্রেক্ষাপট ও সংশ্লিষ্ট ব্যক্তিদের সম্পর্কে জানান।',
    corrections: 'ভুল চোখে পড়লে কোন অংশে কী সংশোধন প্রয়োজন তা লিখুন।',
    contact: 'সংবাদকক্ষ, অংশীদারত্ব বা সাধারণ জিজ্ঞাসার জন্য ইমেইল করুন অথবা ফর্মটি পূরণ করুন।',
    tips: 'খবরের সূত্র আছে? কখন, কোথায়, কী ঘটেছে জানান। সংবেদনশীল ব্যক্তিগত তথ্য পাঠাবেন না।',
    report: 'ভুল দেখেছেন? প্রতিবেদনের লিংক, ভুলের সংক্ষিপ্ত বিবরণ ও প্রাসঙ্গিক তথ্যসূত্র পাঠান।',
    form: 'আমাদের সঙ্গে যোগাযোগ করতে নিচের ফর্মটি পূরণ করুন।',
  },
};
export type PageCopy = typeof defaults.en;
export type WebsitePages = typeof defaults;
export const fields = Object.keys(defaults.en) as (keyof PageCopy)[];
export function validPages(p: WebsitePages) {
  return (['en','bn'] as const).every(l => fields.every(k =>
    typeof p?.[l]?.[k] === 'string' && p[l][k].length <= 1200 && (k === 'newsroom' || p[l][k].trim())));
}
