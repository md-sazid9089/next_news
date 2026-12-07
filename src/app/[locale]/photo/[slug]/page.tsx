import type { Metadata } from 'next';
import Link from '@/components/i18n/LocaleLink';
import { notFound } from 'next/navigation';
import { SectionHeading } from '@/components/common/SectionHeading';
import { BackButton } from '@/components/pages/BackButton';
import { GalleryViewer } from '@/components/pages/GalleryViewer';
import { galleries, getGallery } from '@/data/galleries';
import { localizeGallery } from '@/i18n/content';
import { locales, isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { formatDate } from '@/lib/edition';
import { pageMetadata } from '@/lib/seo';
import styles from '@/components/pages/pages.module.css';

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.flatMap((locale) => galleries.map((g) => ({ locale, slug: g.slug })));
}

function localeFrom(raw: string | undefined): 'en' | 'bn' {
  return isLocale(raw) ? raw : 'en';
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = localeFrom(rawLocale);
  const gallery = getGallery(slug);
  return pageMetadata({ title: gallery ? localizeGallery(gallery, locale).title : t(locale, 'gallery'), path: `/photo/${slug}`, locale });
}

export default async function GalleryPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: rawLocale, slug } = await params;
  const locale = localeFrom(rawLocale);
  const gallery = getGallery(slug);
  if (!gallery) notFound();
  const localized = localizeGallery(gallery, locale);
  const index = galleries.findIndex((g) => g.slug === slug);
  const prev = galleries[index - 1];
  const next = galleries[index + 1];
  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.articleTop}>
        <BackButton fallback="/photo" label={t(locale, 'back')} />
        <p className="meta">{formatDate(localized.publishedAt, locale)}</p>
      </div>
      <SectionHeading as="h1" title={localized.title} href="/photo" />
      <GalleryViewer gallery={localized} />
      <nav aria-label={t(locale, 'otherGalleries')} className={styles.crumbs} style={{ justifyContent: 'space-between', marginTop: 32, display: 'flex' }}>
        {prev ? <Link href={`/photo/${prev.slug}`}>← {localizeGallery(prev, locale).title}</Link> : <span />}
        {next ? <Link href={`/photo/${next.slug}`}>{localizeGallery(next, locale).title} →</Link> : <span />}
      </nav>
    </div>
  );
}
