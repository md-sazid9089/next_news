import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ListingPage } from '@/components/pages/ListingPage';
import { authors, getAuthor } from '@/data/authors';
import { locales, isLocale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { getContent } from '@/lib/content';
import { pageMetadata } from '@/lib/seo';
import styles from './author.module.css';

/** Authors added in the newsroom get a page too, rendered on the first visit. */
export const dynamicParams = true;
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
  const localized = (await getContent(locale)).author(slug);
  return pageMetadata({ title: localized ? localized.name : t(locale, 'author'), description: localized?.bio || undefined, path: `/author/${slug}`, locale });
}

export default async function AuthorPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale: rawLocale, slug } = await params;
  const locale = localeFrom(rawLocale);
  const content = await getContent(locale);
  const author = content.author(slug);
  if (!author) notFound();
  return (
    <ListingPage title={author.name} articles={content.byAuthor(author.slug)} empty={t(locale, 'noStories')}>
      <div className={styles.profile}>
        <span className={styles.avatar} aria-hidden="true">{author.initials}</span>
        <div>
          {author.role && <p className={styles.role}>{author.role}</p>}
          {author.bio && <p className={styles.bio}>{author.bio}</p>}
          {getAuthor(slug) && <p className={styles.note}>{t(locale, 'fictionalContributor')}</p>}
        </div>
      </div>
    </ListingPage>
  );
}
