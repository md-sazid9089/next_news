'use client';

import { Eye, ImageOff, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAdmin } from '../components/shell/AdminContext';
import { AdminLink } from '../components/shell/AdminLink';
import { Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, ErrorState, LoadingRows, PageHeader, Pagination, Select, StatusBadge, TextInput, ui, useToast } from '../components/ui';
import { adminService } from '../data/service';
import { useAsync, useDebounced } from '../hooks/useAsync';
import { useAuthorName } from '../hooks/useAuthorName';
import { ARTICLE_STATUSES, LANGS, type AdminArticle, type ArticleQuery } from '../types';
import { attentionIssues, formatDateTime, headlineOf, relativeTime } from '../utils';
import { CATEGORY_NAME, categoryName } from './lookups';
import s from './screens.module.css';

export function ArticlesScreen({ initialStatus }: { initialStatus?: ArticleQuery['status'] }) {
  const { href } = useAdmin();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [lang, setLang] = useState<ArticleQuery['lang']>('all');
  const [status, setStatus] = useState<ArticleQuery['status']>(initialStatus ?? 'all');
  const [sort, setSort] = useState<ArticleQuery['sort']>('updated');
  const [page, setPage] = useState(1);
  const [pendingDelete, setPendingDelete] = useState<AdminArticle | null>(null);
  const [deleting, setDeleting] = useState(false);
  const q = useDebounced(search);

  const list = useAsync(() => adminService.listArticles({ search: q, category, lang, status, sort, page, pageSize: 12 }), [q, category, lang, status, sort, page]);
  const authorName = useAuthorName(list.data?.items.map((a) => a.authorId) ?? []);
  const resetPage = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const filtered = q || category !== 'all' || lang !== 'all' || status !== 'all';

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await adminService.deleteArticle(pendingDelete.id);
      toast(`Deleted “${headlineOf(pendingDelete)}”.`);
      setPendingDelete(null);
      list.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Content"
        title="News & Articles"
        description="Every story in both languages. Each language version has its own publication status."
        actions={<ButtonLink href={href('/articles/new')} variant="primary" icon={<Plus size={15} aria-hidden />}>New article</ButtonLink>}
      />
      <Card flush>
        <div className={ui.toolbar} role="search">
          <div className={ui.searchBox}>
            <Search size={15} aria-hidden />
            <TextInput type="search" placeholder="Search headlines, excerpts, tags or IDs" value={search} onChange={(e) => resetPage(setSearch)(e.target.value)} aria-label="Search articles" />
          </div>
          <Select className={ui.filter} value={category} onChange={(e) => resetPage(setCategory)(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {Object.entries(CATEGORY_NAME).map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}
          </Select>
          <Select className={ui.filter} value={lang} onChange={(e) => resetPage(setLang)(e.target.value as ArticleQuery['lang'])} aria-label="Filter by language">
            <option value="all">All languages</option>
            <option value="en">Has English</option>
            <option value="bn">Has Bangla</option>
          </Select>
          <Select className={ui.filter} value={status} onChange={(e) => resetPage(setStatus)(e.target.value as ArticleQuery['status'])} aria-label="Filter by status">
            <option value="all">All statuses</option>
            {ARTICLE_STATUSES.map((st) => <option key={st} value={st}>{st[0]!.toUpperCase() + st.slice(1)}</option>)}
            <option value="attention">Needs attention</option>
          </Select>
          <Select className={ui.filter} value={sort} onChange={(e) => setSort(e.target.value as ArticleQuery['sort'])} aria-label="Sort articles">
            <option value="updated">Recently updated</option>
            <option value="headline">Headline A–Z</option>
          </Select>
        </div>

        {list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} title="Articles could not load" />
        ) : list.loading && !list.data ? (
          <LoadingRows rows={8} label="Loading articles" />
        ) : !list.data || list.data.items.length === 0 ? (
          <EmptyState
            title={filtered ? 'No articles match these filters' : 'No articles yet'}
            text={filtered ? 'Try a different search term or clear the filters.' : 'Create the first story for the newsroom.'}
            action={filtered
              ? <Button onClick={() => { setSearch(''); setCategory('all'); setLang('all'); setStatus('all'); setPage(1); }}>Clear filters</Button>
              : <ButtonLink href={href('/articles/new')} variant="primary">New article</ButtonLink>}
          />
        ) : (
          <div className={ui.tableWrap} aria-busy={list.loading}>
            <table className={`${ui.table} ${ui.stackTable}`}>
              <thead>
                <tr>
                  <th scope="col">Article</th>
                  <th scope="col">Section</th>
                  <th scope="col">Languages</th>
                  <th scope="col">Author</th>
                  <th scope="col">Updated</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((a) => {
                  const issues = attentionIssues(a).filter((i) => i.code !== 'missing-translation');
                  return (
                    <tr key={a.id} data-testid="article-row">
                      <td data-label="Article">
                        <div className={s.articleCell}>
                          {a.image?.src ? <img src={a.image.src} alt="" className={s.thumb} loading="lazy" /> : <span className={s.thumbEmpty} title="No featured image"><ImageOff size={15} aria-hidden /></span>}
                          <div style={{ minWidth: 0 }}>
                            <AdminLink to={`/articles/${a.id}`} className={s.headline} lang={a.versions.en ? 'en' : 'bn'}>{headlineOf(a)}</AdminLink>
                            <div className={s.sub}>
                              {a.id}{a.origin === 'site' ? ' · live on site' : ' · newsroom'}
                              {issues.length > 0 && <> · <Badge tone="amber" plain title={issues.map((i) => i.label).join(', ')}>{issues.length} issue{issues.length > 1 ? 's' : ''}</Badge></>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Section" className={s.nowrap}>{categoryName(a.category)}</td>
                      <td data-label="Languages">
                        <div className={s.langs}>
                          {LANGS.map((l) => <StatusBadge key={l} prefix={l.toUpperCase()} status={a.versions[l]?.status ?? 'missing'} />)}
                        </div>
                      </td>
                      <td data-label="Author" className={s.nowrap}>{authorName(a.authorId)}</td>
                      <td data-label="Updated" className={s.nowrap} title={formatDateTime(a.updatedAt)}>{relativeTime(a.updatedAt)}</td>
                      <td>
                        <div className={ui.rowActions}>
                          <ButtonLink href={href(`/articles/${a.id}/preview`)} size="sm" variant="ghost" iconOnly icon={<Eye size={15} aria-hidden />}>{`Preview ${headlineOf(a)}`}</ButtonLink>
                          <ButtonLink href={href(`/articles/${a.id}`)} size="sm" variant="ghost" iconOnly icon={<Pencil size={15} aria-hidden />}>{`Edit ${headlineOf(a)}`}</ButtonLink>
                          <Button size="sm" variant="ghost" iconOnly icon={<Trash2 size={15} aria-hidden />} onClick={() => setPendingDelete(a)}>{`Delete ${headlineOf(a)}`}</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list.data && <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} pageSize={list.data.pageSize} onChange={setPage} label="articles" />}
      </Card>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this article?"
        message={
          <>
            <p style={{ marginTop: 0 }}><strong>{pendingDelete && headlineOf(pendingDelete)}</strong></p>
            <p style={{ marginBottom: 0 }}>Both the English and Bangla versions will be removed from the newsroom workspace. This cannot be undone.</p>
          </>
        }
        confirmLabel="Delete article"
        busy={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
