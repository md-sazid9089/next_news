import { SectionHeading } from '@/components/common/SectionHeading';
import { OverlayNewsCard } from '@/components/news/OverlayNewsCard';
import { galleries } from '@/data/galleries';
import { localizeGallery } from '@/i18n/content';
import { isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { formatDate } from '@/lib/edition';
import { pageMetadata } from '@/lib/seo';
import styles from '@/components/pages/pages.module.css';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  return pageMetadata({ title: t(locale, 'photoGallery'), path: '/photo', locale });
}

export default async function PhotoIndexPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = isLocale(rawLocale) ? rawLocale : 'en';
  return (
    <div className={`container ${styles.page}`}>
      <SectionHeading as="h1" title={t(locale, 'photoGallery')} />
      <div className={styles.galleryGrid}>
        {galleries.map((g) => {
          const gallery = localizeGallery(g, locale);
          return (
            <OverlayNewsCard
              key={g.id}
              href={`/photo/${g.slug}`}
              image={gallery.cover}
              title={gallery.title}
              metaPrimary={formatDate(gallery.publishedAt, locale)}
              dateTime={gallery.publishedAt}
              aspect="4 / 3"
              titleSize={20}
              tracking={0.6}
              padding={20}
              variant="gallery"
              sizes="(max-width: 1024px) 100vw, 33vw"
              as="h2"
            />
          );
        })}
      </div>
    </div>
  );
}
