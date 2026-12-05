import Link from 'next/link';
import { Advertisement } from '@/components/common/Advertisement';
import { ArticleImage } from '@/components/common/ArticleImage';
import { TextNewsCard } from '@/components/news/TextNewsCard';
import { brand } from '@/config/brand';
import { ads } from '@/data/advertisements';
import { getAuthor } from '@/data/authors';
import { getCategory } from '@/data/categories';
import { homepage } from '@/data/homepage';
import { articleHref, categoryHref, getArticles, sectionLabel } from '@/lib/articles';
import { formatDateTime } from '@/lib/edition';
import type { Article } from '@/types/article';
import { BackButton } from './BackButton';
import { ShareButton } from './ShareButton';
import { VideoPlayerDemo } from './VideoPlayerDemo';
import styles from './pages.module.css';

/** Article detail: Editor's Pick rail, 736px reading column, ads and related stories. */
export function ArticlePage({ article }: { article: Article }) {
  const author = getAuthor(article.authorId);
  const category = getCategory(article.category);
  const related = getArticles(article.relatedIds);
  const picks = getArticles(homepage.editorsPick).filter((a) => a.id !== article.id).slice(0, 5);
  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: article.headline,
    description: article.summary,
    image: article.type === 'video' ? undefined : `${brand.siteUrl}${article.image.src}`,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt ?? article.publishedAt,
    author: author ? { '@type': 'Person', name: author.name, url: `${brand.siteUrl}/author/${author.slug}` } : { '@type': 'Organization', name: brand.name },
    publisher: { '@type': 'Organization', name: brand.name, logo: { '@type': 'ImageObject', url: `${brand.siteUrl}${brand.logo.icon512}` } },
    mainEntityOfPage: `${brand.siteUrl}${articleHref(article)}`,
  };

  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.articleTop}>
        <BackButton fallback={categoryHref(article.category)} />
        <nav aria-label="Breadcrumb" className={styles.crumbs}>
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href={categoryHref(article.category)}>{category?.name ?? article.category}</Link>
          {article.subcategory && (
            <>
              <span aria-hidden="true">/</span>
              <Link href={categoryHref(article.category, article.subcategory)}>{sectionLabel(article)}</Link>
            </>
          )}
        </nav>
      </div>
      <div className={styles.articleLayout}>
        <aside className={`${styles.articleLeft} desktop-only`} aria-label="Editor's Pick">
          <h2 className={styles.railTitle}>Editor&apos;s Pick</h2>
          {picks.map((a) => (
            <div key={a.id} className={styles.railItem}>
              <TextNewsCard article={a} titleSize={18} tracking={0.2} time="date" as="h3" />
            </div>
          ))}
        </aside>

        <article className={styles.article}>
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }} />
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
                Published: <time dateTime={article.publishedAt}>{formatDateTime(article.publishedAt)}</time>
                {article.updatedAt && (
                  <> · Updated: <time dateTime={article.updatedAt}>{formatDateTime(article.updatedAt)}</time></>
                )}
                {' · '}
                <Link href={categoryHref(article.category, article.subcategory)}>{sectionLabel(article)}</Link>
              </p>
            </div>
            <ShareButton title={article.headline} />
          </div>

          {article.type === 'video' ? (
            <VideoPlayerDemo article={article} />
          ) : (
            <figure className={styles.figure}>
              <ArticleImage image={article.image} aspect="16 / 9" sizes="(max-width: 1024px) 100vw, 736px" priority />
              {article.image.caption && <figcaption className={styles.caption}>{article.image.caption}</figcaption>}
            </figure>
          )}

          <div className={styles.body}>
            {article.body.map((p, i) => (
              <p key={i} className={i === article.body.length - 1 ? styles.disclaimer : undefined}>{p}</p>
            ))}
          </div>
        </article>

        <aside className={styles.articleRight} aria-label="Related">
          <div className="desktop-only">
            <Advertisement ad={ads.rail1} />
          </div>
          <h2 className={styles.railTitle}>Related News</h2>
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
