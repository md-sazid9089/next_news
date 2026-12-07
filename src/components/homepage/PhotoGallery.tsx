import { SectionHeading } from '@/components/common/SectionHeading';
import { OverlayNewsCard } from '@/components/news/OverlayNewsCard';
import { formatDate } from '@/lib/edition';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import type { Gallery } from '@/types/article';
import styles from './PhotoGallery.module.css';

function Tile({ gallery, large }: { gallery: Gallery; large?: boolean }) {
  return (
    <OverlayNewsCard
      href={`/photo/${gallery.slug}`}
      image={gallery.cover}
      title={gallery.title}
      metaPrimary={formatDate(gallery.publishedAt, gallery.locale)}
      dateTime={gallery.publishedAt}
      aspect="4 / 3"
      titleSize={large ? 20 : 16}
      tracking={large ? 0.6 : 0.48}
      padding={large ? 24 : 16}
      variant="gallery"
      sizes={large ? '(max-width: 1024px) 100vw, 48vw' : '(max-width: 1024px) 50vw, 23vw'}
      as="h3"
    />
  );
}

/**
 * "In Pictures" mosaic: large central gallery with two beneath it, flanked by
 * three stacked galleries on each side (12-col grid, 3 / 6 / 3).
 */
export function PhotoGallery({ galleries, locale = 'en' }: { galleries: Gallery[]; locale?: Locale }) {
  const [center, ...rest] = galleries;
  if (!center) return null;
  const left = rest.slice(0, 3);
  const below = rest.slice(3, 5);
  const right = rest.slice(5, 8);
  return (
    <section className={styles.section} aria-labelledby="in-pictures">
      <SectionHeading title={t(locale, 'inPictures')} href="/photo" />
      <div className={styles.mosaic}>
        <div className={`${styles.side} ${styles.left}`}>
          {left.map((g) => <Tile key={g.id} gallery={g} />)}
        </div>
        <div className={styles.center}>
          <Tile gallery={center} large />
          <div className={styles.below}>
            {below.map((g) => <Tile key={g.id} gallery={g} />)}
          </div>
        </div>
        <div className={`${styles.side} ${styles.right}`}>
          {right.map((g) => <Tile key={g.id} gallery={g} />)}
        </div>
      </div>
    </section>
  );
}
