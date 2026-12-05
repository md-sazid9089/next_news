import { SectionHeading } from '@/components/common/SectionHeading';
import { OverlayNewsCard } from '@/components/news/OverlayNewsCard';
import { galleries } from '@/data/galleries';
import { formatDate } from '@/lib/edition';
import styles from '@/components/pages/pages.module.css';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({ title: 'In Pictures', path: '/photo' });

export default function PhotoIndexPage() {
  return (
    <div className={`container ${styles.page}`}>
      <SectionHeading as="h1" title="In Pictures" />
      <div className={styles.galleryGrid}>
        {galleries.map((g) => (
          <OverlayNewsCard
            key={g.id}
            href={`/photo/${g.slug}`}
            image={g.cover}
            title={g.title}
            metaPrimary={formatDate(g.publishedAt)}
            dateTime={g.publishedAt}
            aspect="4 / 3"
            titleSize={20}
            tracking={0.6}
            padding={20}
            variant="gallery"
            sizes="(max-width: 1024px) 100vw, 33vw"
            as="h2"
          />
        ))}
      </div>
    </div>
  );
}
