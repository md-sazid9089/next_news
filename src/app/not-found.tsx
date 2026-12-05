import Link from 'next/link';
import { SectionHeading } from '@/components/common/SectionHeading';
import styles from '@/components/pages/pages.module.css';

export default function NotFound() {
  return (
    <div className={`container ${styles.page} ${styles.narrow}`}>
      <SectionHeading as="h1" title="Page not found" />
      <div className={styles.body}>
        <p>The page you are looking for does not exist in this educational demonstration platform.</p>
        <p><Link href="/" style={{ textDecoration: 'underline' }}>Return to the homepage</Link> or <Link href="/search" style={{ textDecoration: 'underline' }}>search the archive</Link>.</p>
      </div>
    </div>
  );
}
