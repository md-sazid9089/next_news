import { SectionHeading } from '@/components/common/SectionHeading';
import { OverlayNewsCard } from '@/components/news/OverlayNewsCard';
import { StandardNewsCard } from '@/components/news/StandardNewsCard';
import { HorizontalNewsCard } from '@/components/news/HorizontalNewsCard';
import { VideoNewsCard } from '@/components/news/VideoNewsCard';
import { articleHref, sectionLabel } from '@/lib/articles';
import { getContent } from '@/lib/content';
import { formatRelative } from '@/lib/edition';
import type { Article } from '@/types/article';
import type { Category } from '@/types/category';
import type { Locale } from '@/i18n/config';
import { t } from '@/i18n/messages';
import { SubNav } from './SubNav';
import styles from './pages.module.css';

function LeadPair({ articles }: { articles: Article[] }) {
  return (
    <div className={styles.leadPair}>
      {articles.map((a) => (
        <OverlayNewsCard
          key={a.id}
          href={articleHref(a)}
          image={a.image}
          title={a.headline}
          prefix={a.prefix}
          metaPrimary={formatRelative(a.publishedAt, a.locale)}
          metaSecondary={sectionLabel(a)}
          dateTime={a.publishedAt}
          aspect="16 / 9"
          titleSize={28}
          tracking={0.84}
          padding={24}
          variant="feature"
          sizes="(max-width: 1024px) 100vw, 50vw"
          as="h2"
        />
      ))}
    </div>
  );
}

function CardRow({ articles }: { articles: Article[] }) {
  return (
    <div className={styles.cardRow}>
      {articles.map((a) => (
        <StandardNewsCard key={a.id} article={a} aspect="16 / 10" titleSize={20} sizes="(max-width: 1024px) 100vw, 20vw" />
      ))}
    </div>
  );
}

/** Section landing page: lead pair, a five-card row and one block per subcategory. */
export async function CategoryPage({ category, subcategory, locale = 'en' }: { category: Category; subcategory?: string; locale?: Locale }) {
  const sub = category.subcategories.find((s) => s.slug === subcategory);
  const content = await getContent(locale);
  const list = content.byCategory(category.slug, subcategory);
  const isMultimedia = category.slug === 'next-multimedia';

  return (
    <>
      <div className="container desktop-only">
        <SubNav category={category} active={subcategory} locale={locale} />
      </div>
      <div className={`container ${styles.page}`}>
        <SectionHeading as="h1" title={sub ? sub.name : category.name} href={sub ? `/${category.slug}` : undefined} />
        {list.length === 0 && (
          <p className={styles.empty}>{t(locale, 'emptyCategory')}</p>
        )}

        {isMultimedia ? (
          <div className={styles.videoGrid}>
            {list.map((a) => <VideoNewsCard key={a.id} article={a} titleSize={24} />)}
          </div>
        ) : (
          <>
            {list.length > 0 && <LeadPair articles={list.slice(0, 2)} />}
            {list.length > 2 && <CardRow articles={list.slice(2, 7)} />}
            {sub
              ? list.length > 7 && (
                  <div className={styles.list}>
                    {list.slice(7).map((a) => (
                      <div key={a.id} className={styles.listItem}>
                        <HorizontalNewsCard article={a} thumbWidth={220} thumbAspect="16 / 9" titleSize={24} as="h3" />
                      </div>
                    ))}
                  </div>
                )
              : category.subcategories.map((s) => {
                  const items = content.byCategory(category.slug, s.slug);
                  if (items.length === 0) return null;
                  return (
                    <section key={s.slug} className={styles.subBlock}>
                      <SectionHeading title={s.name} href={`/${category.slug}/${s.slug}`} />
                      <div className={styles.subGrid}>
                        {items[0] && (
                          <div className={styles.subLead}>
                            <HorizontalNewsCard article={items[0]} thumbWidth={290} thumbAspect="4 / 3" titleSize={28} tracking={0.4} as="h3" />
                          </div>
                        )}
                        {items.slice(1, 3).map((a) => (
                          <StandardNewsCard key={a.id} article={a} imageBelow showIntro titleSize={20} sizes="(max-width: 1024px) 100vw, 20vw" />
                        ))}
                      </div>
                    </section>
                  );
                })}
          </>
        )}
      </div>
    </>
  );
}
