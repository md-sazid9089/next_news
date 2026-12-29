'use client';

import { Monitor, Pencil, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { ArticlePreview } from '../components/editor/ArticlePreview';
import ed from '../components/editor/editor.module.css';
import { useAdmin } from '../components/shell/AdminContext';
import { Button, ButtonLink, Card, EmptyState, ErrorState, LoadingRows, Notice, PageHeader, StatusBadge, Tabs } from '../components/ui';
import { adminService } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import { LANGS, LANG_LABEL, type Lang } from '../types';
import { authorNameIn } from '@/lib/authorNames';
import { headlineOf } from '../utils';
import { authorName, categoryName } from './lookups';
import s from './screens.module.css';

export function PreviewScreen({ id }: { id: string }) {
  const { href } = useAdmin();
  const [lang, setLang] = useState<Lang>('en');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const article = useAsync(() => adminService.getArticle(id), [id]);
  // Names are a convenience here: if they cannot load, the built-in name or the id is shown instead.
  const authors = useAsync(() => adminService.listAuthors().catch(() => []), []);
  const cats = useAsync(() => adminService.listCategories(), []);

  if (article.error) return <Card><ErrorState error={article.error} onRetry={article.reload} /></Card>;
  if (article.loading) return <Card><LoadingRows rows={6} label="Loading preview" /></Card>;
  if (!article.data) return <Card><EmptyState title="Article not found" action={<ButtonLink href={href('/articles')} variant="primary">Back to articles</ButtonLink>} /></Card>;
  const a = article.data;
  const author = authors.data?.find((x) => x.id === a.authorId);
  const cat = cats.data?.find((c) => c.slug === a.category);
  return (
    <>
      <PageHeader
        eyebrow="Preview"
        title={headlineOf(a, lang)}
        description={<span className={s.inlineActions}>{LANGS.map((l) => <StatusBadge key={l} prefix={l.toUpperCase()} status={a.versions[l]?.status ?? 'missing'} />)}</span>}
        actions={<ButtonLink href={href(`/articles/${a.id}`)} variant="primary" icon={<Pencil size={15} aria-hidden />}>Edit article</ButtonLink>}
      />
      <div className={s.stack}>
        {a.versions[lang] && a.versions[lang]!.status !== 'published' && <Notice tone="info">This {LANG_LABEL[lang]} version is not public. Readers cannot see it until it is published.</Notice>}
        <div className={ed.previewBar}>
          <Tabs idPrefix="preview-lang" label="Preview language" value={lang} onChange={setLang} items={LANGS.map((l) => ({ id: l, label: LANG_LABEL[l] }))} />
          <div className={s.inlineActions}>
            <Button size="sm" variant={device === 'desktop' ? 'primary' : 'secondary'} icon={<Monitor size={14} aria-hidden />} onClick={() => setDevice('desktop')} aria-pressed={device === 'desktop'}>Desktop</Button>
            <Button size="sm" variant={device === 'mobile' ? 'primary' : 'secondary'} icon={<Smartphone size={14} aria-hidden />} onClick={() => setDevice('mobile')} aria-pressed={device === 'mobile'}>Mobile</Button>
          </div>
        </div>
        <div className={`${ed.previewFrame} ${device === 'mobile' ? ed.previewFrameMobile : ''}`} id="preview-lang-panel" role="tabpanel">
          <ArticlePreview article={a} lang={lang} categoryLabel={lang === 'bn' ? cat?.nameBn ?? categoryName(a.category) : categoryName(a.category)} author={author ? authorNameIn(author, lang) : authorName(a.authorId)} />
        </div>
      </div>
    </>
  );
}
