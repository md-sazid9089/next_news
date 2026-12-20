import Link from '@/components/i18n/LocaleLink';
import { Advertisement } from '@/components/common/Advertisement';
import { ArticleImage } from '@/components/common/ArticleImage';
import { TextNewsCard } from '@/components/news/TextNewsCard';
import { brand } from '@/config/brand';
import { getAds } from '@/lib/ads';
import { getAuthor } from '@/data/authors';
import { getCategory } from '@/data/categories';
import { localizeAuthor, localizeCategory } from '@/i18n/content';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { articleHref, categoryHref, sectionLabel } from '@/lib/articles';
import { getContent } from '@/lib/content';
import { formatDateTime } from '@/lib/edition';
import type { Article } from '@/types/article';
import { BackButton } from './BackButton';
import { ShareButton } from './ShareButton';
import { VideoPlayerDemo } from './VideoPlayerDemo';
import styles from './pages.module.css';

/** Article detail: Editor's Pick rail, 736px reading column, ads and related stories. */
export async function ArticlePage({ article, locale = 'en' }: { article: Article; locale?: Locale }) {
  const baseAuthor = getAuthor(article.authorId);
  const author = baseAuthor ? localizeAuthor(baseAuthor, locale) : undefined;
  const category = getCategory(article.category);
  const localizedCategory = category ? localizeCategory(category, locale) : undefined;
  const content = await getContent(locale);
  const related = content.pick(article.relatedIds);
  const picks = content.home.editorsPick.filter((a) => a.id !== article.id).slice(0, 5);
  const localePrefix = locale === 'bn' ? '/bn' : '';
  const articlePath = articleHref(article);
  const canonicalPath = `${localePrefix}${articlePath}`;
  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: article.headline,
    description: article.summary,
    image: article.type === 'video' ? undefined : `${brand.siteUrl}${article.image.src}`,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt ?? article.publishedAt,
    author: author ? { '@type': 'Person', name: author.name, url: `${brand.siteUrl}${localePrefix}/author/${author.slug}` } : { '@type': 'Organization', name: brand.name },
    publisher: { '@type': 'NewsMediaOrganization', '@id': `${brand.siteUrl}/#organization`, name: brand.name, url: brand.siteUrl, logo: { '@type': 'ImageObject', url: `${brand.siteUrl}${brand.logo.icon512}` } },
    mainEntityOfPage: `${brand.siteUrl}${canonicalPath}`,
    inLanguage: locale,
    articleSection: localizedCategory?.name ?? article.category,
  };
  const crumbs = [
    { name: t(locale, 'home'), path: '/' },
    { name: localizedCategory?.name ?? article.category, path: categoryHref(article.category) },
    ...(article.subcategory ? [{ name: sectionLabel(article), path: categoryHref(article.category, article.subcategory) }] : []),
    { name: article.headline, path: articlePath },
  ];
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${brand.siteUrl}${localePrefix}${c.path === '/' && localePrefix ? '' : c.path}` })),
  };

  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.articleTop}>
        <BackButton fallback={categoryHref(article.category)} label={t(locale, 'back')} />
        <nav aria-label={t(locale, 'breadcrumb')} className={styles.crumbs}>
          <Link href="/">{t(locale, 'home')}</Link>
          <span aria-hidden="true">/</span>
          <Link href={categoryHref(article.category)}>{localizedCategory?.name ?? article.category}</Link>
          {article.subcategory && (
            <>
              <span aria-hidden="true">/</span>
              <Link href={categoryHref(article.category, article.subcategory)}>{sectionLabel(article)}</Link>
            </>
          )}
        </nav>
      </div>
      <div className={styles.articleLayout}>
        <aside className={`${styles.articleLeft} desktop-only`} aria-label={t(locale, 'editorPick')}>
          <h2 className={styles.railTitle}>{t(locale, 'editorPick')}</h2>
          {picks.map((a) => (
            <div key={a.id} className={styles.railItem}>
              <TextNewsCard article={a} titleSize={18} tracking={0.2} time="date" as="h3" />
            </div>
          ))}
        </aside>

        <article className={styles.article}>
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([articleJsonLd, breadcrumbJsonLd]).replace(/</g, '\\u003c') }} />
          <h1 className={`headline ${styles.articleTitle}`}>
            {article.prefix && (
              <>
                <span className="prefix">{article.prefix}</span> /{' '}
              </>
            )}
            {article.headline}
          </h1>
          <div className={styles.byline}>
            <div>
              {author && (
                <p className={styles.authorLine}>
                  <Link href={`/author/${author.slug}`}>{author.name}</Link>
                </p>
              )}
              <p className="meta">
                {t(locale, 'published')}: <time dateTime={article.publishedAt}>{formatDateTime(article.publishedAt, locale)}</time>
                {article.updatedAt && (
                  <>{' · '}{t(locale, 'updated')}: <time dateTime={article.updatedAt}>{formatDateTime(article.updatedAt, locale)}</time></>
                )}
                {' · '}
                <Link href={categoryHref(article.category, article.subcategory)}>{sectionLabel(article)}</Link>
              </p>
            </div>
            <ShareButton title={article.headline} url={`${brand.siteUrl}${canonicalPath}`} label={t(locale, 'share')} copiedLabel={t(locale, 'linkCopied')} />
          </div>

          {article.type === 'video' ? (
            <VideoPlayerDemo article={article} />
          ) : (
            <figure className={styles.figure}>
              <ArticleImage image={article.image} aspect="16 / 9" sizes="(max-width: 1024px) 100vw, 736px" priority />
              {article.image.caption && <figcaption className={styles.caption}>{article.image.caption}</figcaption>}
            </figure>
          )}

          {article.bodyHtml !== undefined ? (
            // Sanitised on the server by `sanitizeHtml` before it reaches this component.
            <div className={styles.body} dangerouslySetInnerHTML={{ __html: article.bodyHtml }} />
          ) : (
            <div className={styles.body}>
              {article.body.map((p, i) => (
                <p key={i} className={i === article.body.length - 1 ? styles.disclaimer : undefined}>{p}</p>
              ))}
            </div>
          )}
        </article>

        <aside className={styles.articleRight} aria-label={t(locale, 'relatedStories')}>
          <div className="desktop-only">
            <Advertisement ad={(await getAds()).articleRail} />
          </div>
          <h2 className={styles.railTitle}>{t(locale, 'relatedStories')}</h2>
          {related.map((a) => (
            <div key={a.id} className={styles.railItem}>
              <TextNewsCard article={a} titleSize={20} time="date" as="h3" />
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
