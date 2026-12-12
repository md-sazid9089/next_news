import type { AdminArticle, Lang } from '../../types';
import { staffBodyHtml, staffImageSrc } from '../../data/service';
import { formatDateTime } from '../../utils';
import styles from './editor.module.css';

/** Approximates the public article template so editors can check copy before publishing. */
export function ArticlePreview({ article, lang, categoryLabel, author }: { article: AdminArticle; lang: Lang; categoryLabel: string; author: string }) {
  const v = article.versions[lang];
  if (!v) return <p className={styles.previewMissing}>There is no {lang === 'bn' ? 'Bangla' : 'English'} version of this article yet.</p>;
  return (
    <article className={styles.preview} lang={lang}>
      <p className={styles.previewSection}>{categoryLabel}</p>
      <h1 className={styles.previewHeadline}>
        {article.prefix && <span className={styles.previewPrefix}>{article.prefix} </span>}
        {v.headline || 'Untitled'}
      </h1>
      {v.excerpt && <p className={styles.previewExcerpt}>{v.excerpt}</p>}
      <p className={styles.previewMeta}>
        {author} · {v.status === 'published' ? `Published ${formatDateTime(v.publishedAt)}` : v.status === 'scheduled' ? `Scheduled for ${formatDateTime(v.scheduledFor)}` : 'Not yet published'}
      </p>
      {article.image?.src && (
        <figure className={styles.previewFigure}>
          <img src={staffImageSrc(article.image.src)} alt={article.image.alt} />
          {(article.image.caption || article.image.credit) && (
            <figcaption>
              {article.image.caption} {article.image.credit && <span>Photo: {article.image.credit}</span>}
            </figcaption>
          )}
        </figure>
      )}
      <div className={styles.previewBody} dangerouslySetInnerHTML={{ __html: staffBodyHtml(v.body) || '<p><em>No body text yet.</em></p>' }} />
    </article>
  );
}
