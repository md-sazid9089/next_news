export interface StaticPage {
  slug: string;
  title: string;
  paragraphs: string[];
  /** Placeholder pages describe features that need a backend or external service. */
  placeholder?: boolean;
}

export const staticPages: StaticPage[] = [
  { slug: "about-us", title: "About Us", paragraphs: ["The Next News is a digital news platform delivering timely news, insightful analysis and stories that matter, in both English and Bangla.", "Our newsroom covers national news, politics, business, sports, lifestyle, opinion and culture, with every story available in English and Bangla.", "The Next News is not affiliated with, endorsed by, or connected to any other news organisation."] },
  { slug: "contact-us", title: "Contact Us", paragraphs: ["For news tips, corrections, advertising and general enquiries, email us or message us on our official social media pages."] },
  { slug: "comment-policy", title: "Comment Policy", paragraphs: ["Readers are encouraged to keep discussion civil, relevant and free of personal attacks, hate speech and misinformation.", "Reader comments are not currently enabled."] },
  { slug: "apps", title: "Apps", placeholder: true, paragraphs: ["The Next News mobile apps are coming soon."] },
  { slug: "archive", title: "Archive", placeholder: true, paragraphs: ["A date-based archive is coming soon. Use Today’s News or search to browse our stories."] },
  { slug: "advertisement", title: "Advertisement", paragraphs: ["Advertising on The Next News is available in 300×250 sidebar units and full-width banner placements.", "Some advertisements currently shown are placeholder creatives and do not represent real businesses or offers."] },
  { slug: "conference-hall", title: "Conference Hall", placeholder: true, paragraphs: ["Conference hall booking is coming soon."] },
  { slug: "e-paper", title: "E-paper", placeholder: true, paragraphs: ["The Next News e-paper is coming soon."] },
  { slug: "bangla", title: "বাংলা সংস্করণ", paragraphs: ["The entire site is available in Bangla. Use the বাংলা/English button in the navigation bar to switch languages."] },
  { slug: "account", title: "Account", placeholder: true, paragraphs: ["Reader accounts and subscriptions are coming soon."] },
  { slug: "privacy-policy", title: "Privacy Policy", paragraphs: ["The Next News uses a cookie to remember your preferred language. Reader accounts, comments and subscriptions are not currently offered, so we do not ask readers for personal data.", "To understand which stories readers find useful, we count page visits with our own anonymous statistics. Two first-party cookies hold random identifiers (one for up to 13 months, one for 30 minutes of inactivity); they are not shared with anyone or used for advertising profiles. We do not store IP addresses. If your browser sends Global Privacy Control or Do Not Track, these cookies are not set. Statistics are kept for a limited period and then deleted."] },
];

export function getStaticPage(slug: string): StaticPage | undefined {
  return staticPages.find((p) => p.slug === slug);
}
