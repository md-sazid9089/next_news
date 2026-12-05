import { brand } from '@/config/brand';

export interface StaticPage {
  slug: string;
  title: string;
  paragraphs: string[];
  /** Placeholder pages describe features that need a backend or external service. */
  placeholder?: boolean;
}

const disclaimer =
  `${brand.name} is an educational news platform created to demonstrate modern digital publishing and frontend development. Articles, images and advertisements may contain fictional or demonstration content.`;

export const staticPages: StaticPage[] = [
  {
    slug: 'about-us',
    title: 'About Us',
    paragraphs: [
      disclaimer,
      `${brand.name} is an independent demonstration of editorial layout, typography hierarchy, responsive composition and accessible interaction patterns for a modern English-language news site.`,
      'The interface study began as an unofficial educational recreation of thedailystar.net. It is not affiliated with, endorsed by, or connected to The Daily Star, and all content is fictional demonstration material.',
      'The codebase uses Next.js, React, TypeScript and CSS Modules, with structured local data that can later be replaced by an API or CMS.',
    ],
  },
  { slug: 'contact-us', title: 'Contact Us', paragraphs: ['This is a demonstration page. No messages are collected or sent.', 'In a production newspaper, this page would list newsroom, advertising and subscription contacts along with a postal address and phone numbers.', disclaimer] },
  { slug: 'comment-policy', title: 'Comment Policy', paragraphs: ['Demonstration policy: readers are encouraged to keep discussion civil, relevant and free of personal attacks, hate speech and misinformation.', 'Comments are not enabled in this educational platform because they require a backend service.', disclaimer] },
  { slug: 'apps', title: 'Apps', placeholder: true, paragraphs: ['Mobile apps are outside the scope of this frontend demonstration. In production this page would link to iOS and Android store listings.', disclaimer] },
  { slug: 'archive', title: 'Archive', placeholder: true, paragraphs: ['A date-based archive requires a content backend. Use Today’s News or the search page to browse the demonstration articles included in this platform.', disclaimer] },
  { slug: 'advertisement', title: 'Advertisement', paragraphs: ['All advertising creatives shown in this demonstration are fictional graphics created for layout study. They do not represent real businesses or offers.', 'Slots reproduce measured editorial sizes: a 728×90 leaderboard, 300×250 rail units and a full-width campaign strip.', disclaimer] },
  { slug: 'conference-hall', title: 'Conference Hall', placeholder: true, paragraphs: ['Venue booking is a backend service and is represented here as a placeholder only.', disclaimer] },
  { slug: 'e-paper', title: 'E-paper', placeholder: true, paragraphs: ['Educational placeholder: a digital replica of the print edition is not part of this frontend demonstration.', disclaimer] },
  { slug: 'bangla', title: 'বাংলা সংস্করণ', placeholder: true, paragraphs: ['Educational placeholder: the Bangla edition is represented as a separate section placeholder in this demonstration.', disclaimer] },
  { slug: 'account', title: 'Account', placeholder: true, paragraphs: ['Sign-in and subscriber accounts require an authentication backend and are demonstration-only in this platform.', disclaimer] },
  { slug: 'privacy-policy', title: 'Privacy Policy', paragraphs: ['This educational platform does not use cookies, analytics or tracking, and collects no personal data.', disclaimer] },
];

export function getStaticPage(slug: string): StaticPage | undefined {
  return staticPages.find((p) => p.slug === slug);
}
