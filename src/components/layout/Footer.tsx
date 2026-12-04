import { Facebook, Instagram, Linkedin, Twitter, Youtube } from 'lucide-react';
import Link from 'next/link';
import { footerLinks } from './footerLinks';
import { Wordmark } from './Wordmark';
import styles from './Footer.module.css';

function PinterestGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M11 7.5c2.8-.6 5 1 5 3.4 0 2.3-1.5 4-3.4 4-.9 0-1.6-.5-1.8-1.1L10 19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const social = [
  { label: 'Facebook', href: 'https://www.facebook.com/', icon: <Facebook size={18} /> },
  { label: 'YouTube', href: 'https://www.youtube.com/', icon: <Youtube size={18} /> },
  { label: 'X (Twitter)', href: 'https://x.com/', icon: <Twitter size={18} /> },
  { label: 'Pinterest', href: 'https://www.pinterest.com/', icon: <PinterestGlyph /> },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/', icon: <Linkedin size={18} /> },
  { label: 'Instagram', href: 'https://www.instagram.com/', icon: <Instagram size={18} /> },
];

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.top}>
          <Wordmark size="footer" />
          <div className={styles.follow}>
            <span className={styles.followLabel}>Follow Us</span>
            <ul className={styles.social}>
              {social.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`${s.label} (external site, demo link)`}>
                    {s.icon}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <nav aria-label="Footer">
          <ul className={styles.links}>
            {footerLinks.map((l) => (
              <li key={l.href}><Link href={l.href}>{l.label}</Link></li>
            ))}
          </ul>
        </nav>
        <div className={styles.copyright}>
          <p className={styles.credit}>
            © 2026 Educational clone <span aria-hidden="true">|</span> Built for teaching frontend layout
          </p>
          <p className={styles.notice}>
            Unofficial educational project: not affiliated with, endorsed by, or connected to The Daily Star. All articles,
            people and advertisements are fictional demonstration content and photographs are AI-generated, so this page
            must not be mistaken for the publication.
          </p>
        </div>
      </div>
    </footer>
  );
}
