import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingPage } from '@/components/pages/ListingPage';
import { authors, getAuthor } from '@/data/authors';
import { localizeAuthor } from '@/i18n/content';
import { locales, isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { getContent } from '@/lib/content';
import { pageMetadata } from '@/lib/seo';
import styles from './author.module.css';

export const dynamicParams = false;
export const revalidate = 300;

export function generateStaticParams() {
  return locales.flatMap((locale) => authors.map((a) => ({ locale, slug: a.slug })));
}

function localeFrom(raw: string | undefined): 'en' | 'bn' {
  return isLocale(raw) ? raw : 'en';
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = localeFrom(rawLocale);
  const author = getAuthor(slug);
  const localized = author ? localizeAuthor(author, locale) : undefined;
  return pageMetadata({ title: localized ? localized.name : t(locale, 'author'), description: localized?.bio, path: `/author/${slug}`, locale });
}

export default async function AuthorPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: rawLocale, slug } = await params;
  const locale = localeFrom(rawLocale);
  const author = getAuthor(slug);
  if (!author) notFound();
  const localizedAuthor = localizeAuthor(author, locale);
  return (
    <ListingPage title={localizedAuthor.name} articles={(await getContent(locale)).byAuthor(author.slug)} empty={t(locale, 'noStories')}>
      <div className={styles.profile}>
        <span className={styles.avatar} aria-hidden="true">{localizedAuthor.initials}</span>
        <div>
          <p className={styles.role}>{localizedAuthor.role}</p>
          <p className={styles.bio}>{localizedAuthor.bio}</p>
          <p className={styles.note}>{t(locale, 'fictionalContributor')}</p>
        </div>
      </div>
    </ListingPage>
  );
}
