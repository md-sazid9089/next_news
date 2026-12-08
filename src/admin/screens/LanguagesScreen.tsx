'use client';

import { ArrowLeftRight, CheckCircle2, Link2, Plus, Save, Search, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { RichTextEditor } from '../components/editor/RichTextEditor';
import { useAdmin, useUnsavedChanges } from '../components/shell/AdminContext';
import { AdminLink } from '../components/shell/AdminLink';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, LoadingRows, Notice, PageHeader, Pagination, Select, StatusBadge, Stat, Tabs, TextArea, TextInput, ui, useToast } from '../components/ui';
import { adminService, blankVersion } from '../data/service';
import { useAsync, useDebounced } from '../hooks/useAsync';
import { LANGS, LANG_LABEL, type AdminArticle, type ArticleStatus, type Lang } from '../types';
import { formatDateTime, headlineOf, sanitizeHtml } from '../utils';
import { categoryName } from './lookups';
import s from './screens.module.css';
import lm from './languages.module.css';

type View = 'overview' | 'en' | 'bn';
type TranslationState = 'complete' | 'in-progress' | 'missing' | 'outdated';

export function translationState(a: AdminArticle): TranslationState {
  const en = a.versions.en;
  const bn = a.versions.bn;
  if (!en || !bn) return 'missing';
  if (en.status === 'published' && bn.status !== 'published') return 'in-progress';
  if (bn.status !== 'published' && en.status !== 'published') return 'in-progress';
  if (new Date(en.updatedAt).getTime() - new Date(bn.updatedAt).getTime() > 60 * 60_000) return 'outdated';
  return 'complete';
}

const STATE_BADGE: Record<TranslationState, { tone: 'green' | 'amber' | 'red' | 'blue'; label: string }> = {
  complete: { tone: 'green', label: 'Linked · complete' },
  'in-progress': { tone: 'blue', label: 'In progress' },
  missing: { tone: 'red', label: 'Missing translation' },
  outdated: { tone: 'amber', label: 'English updated since' },
};

export function LanguagesScreen({ initialArticle }: { initialArticle?: string }) {
  const [view, setView] = useState<View>('overview');
  const [filter, setFilter] = useState<'all' | TranslationState>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | null>(initialArticle ?? null);
  const q = useDebounced(search);
  const all = useAsync(() => adminService.listArticles({ pageSize: 1000 }), []);

  const rows = useMemo(() => {
    const items = all.data?.items ?? [];
    const needle = q.toLowerCase();
    return items.filter((a) => {
      if (view !== 'overview' && !a.versions[view]) return false;
      if (filter !== 'all' && translationState(a) !== filter) return false;
      if (needle && !LANGS.some((l) => a.versions[l]?.headline.toLowerCase().includes(needle)) && !a.id.includes(needle)) return false;
      return true;
    });
  }, [all.data, view, filter, q]);

  const counts = useMemo(() => {
    const items = all.data?.items ?? [];
    return {
      en: items.filter((a) => a.versions.en).length,
      bn: items.filter((a) => a.versions.bn).length,
      missingBn: items.filter((a) => !a.versions.bn).length,
      missingEn: items.filter((a) => !a.versions.en).length,
      linked: items.filter((a) => a.versions.en && a.versions.bn).length,
    };
  }, [all.data]);

  if (editing) {
    return <TranslationEditor id={editing} onClose={() => { setEditing(null); all.reload(); }} />;
  }

  const pageSize = 15;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * pageSize, current * pageSize);

  return (
    <>
      <PageHeader eyebrow="Content" title="Language Manager" description="English and Bangla versions are linked per article but published independently. Publishing one never publishes the other." />
      <div className={s.stack}>
        <div className={s.statGrid} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
          <Stat label="English versions" value={all.data ? counts.en : '—'} />
          <Stat label="Bangla versions" value={all.data ? counts.bn : '—'} />
          <Stat label="Linked pairs" value={all.data ? counts.linked : '—'} icon={<Link2 size={15} />} />
          <Stat label="Missing Bangla" value={all.data ? counts.missingBn : '—'} meta={<button type="button" className={lm.linkButton} onClick={() => { setFilter('missing'); setView('en'); setPage(1); }}>Show</button>} />
          <Stat label="Missing English" value={all.data ? counts.missingEn : '—'} meta={<button type="button" className={lm.linkButton} onClick={() => { setFilter('missing'); setView('bn'); setPage(1); }}>Show</button>} />
        </div>
        <Card flush>
          <div style={{ padding: '0 12px' }}>
            <Tabs idPrefix="lm" label="Language lists" value={view} onChange={(v) => { setView(v); setPage(1); }} items={[
              { id: 'overview', label: 'Linked overview' },
              { id: 'en', label: 'English articles', count: all.data ? counts.en : undefined },
              { id: 'bn', label: 'Bangla articles', count: all.data ? counts.bn : undefined },
            ]} />
          </div>
          <div className={ui.toolbar} role="search">
            <div className={ui.searchBox}>
              <Search size={15} aria-hidden />
              <TextInput type="search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search English or Bangla headlines" aria-label="Search translations" />
            </div>
            <Select className={ui.filter} value={filter} onChange={(e) => { setFilter(e.target.value as typeof filter); setPage(1); }} aria-label="Filter by translation status">
              <option value="all">All translation states</option>
              <option value="missing">Missing translation</option>
              <option value="in-progress">In progress</option>
              <option value="outdated">English updated since</option>
              <option value="complete">Complete</option>
            </Select>
          </div>
          <div id="lm-panel" role="tabpanel" aria-labelledby={`lm-tab-${view}`}>
            {all.error ? <ErrorState error={all.error} onRetry={all.reload} /> : all.loading ? <LoadingRows rows={6} label="Loading translations" /> : visible.length === 0 ? (
              <EmptyState title="No articles match" text="Change the filter or search term." />
            ) : (
              <div className={ui.tableWrap}>
                <table className={`${ui.table} ${ui.stackTable}`}>
                  <thead>
                    <tr>
                      {view !== 'bn' && <th scope="col">English</th>}
                      {view !== 'en' && <th scope="col">Bangla</th>}
                      <th scope="col">Translation</th>
                      <th scope="col"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((a) => {
                      const state = translationState(a);
                      return (
                        <tr key={a.id} data-testid="lm-row">
                          {view !== 'bn' && (
                            <td data-label="English" style={{ minWidth: 220 }}>
                              {a.versions.en ? <><span className={s.headline}>{a.versions.en.headline}</span><div className={s.chips}><StatusBadge status={a.versions.en.status} /><span className={s.sub}>{categoryName(a.category)}</span></div></> : <Badge tone="red">No English version</Badge>}
                            </td>
                          )}
                          {view !== 'en' && (
                            <td data-label="Bangla" lang="bn" style={{ minWidth: 220 }}>
                              {a.versions.bn ? <><span className={s.headline}>{a.versions.bn.headline}</span><div className={s.chips}><StatusBadge status={a.versions.bn.status} /></div></> : <Badge tone="red">Bangla missing</Badge>}
                            </td>
                          )}
                          <td data-label="Translation"><Badge tone={STATE_BADGE[state].tone}>{STATE_BADGE[state].label}</Badge></td>
                          <td>
                            <div className={ui.rowActions}>
                              <Button size="sm" icon={state === 'missing' ? <Plus size={14} aria-hidden /> : <ArrowLeftRight size={14} aria-hidden />} onClick={() => setEditing(a.id)}>
                                {state === 'missing' ? 'Translate' : 'Side by side'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <Pagination page={current} pages={pages} total={rows.length} pageSize={pageSize} onChange={setPage} label="articles" />
        </Card>
      </div>
    </>
  );
}

function TranslationEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const article = useAsync(() => adminService.getArticle(id), [id]);
  if (article.error) return <Card><ErrorState error={article.error} onRetry={article.reload} /></Card>;
  if (article.loading) return <Card><LoadingRows rows={6} label="Loading translation" /></Card>;
  if (!article.data) return <Card><EmptyState title="Article not found" action={<Button onClick={onClose}>Back to Language Manager</Button>} /></Card>;
  return <SideBySide initial={article.data} onClose={onClose} />;
}

function SideBySide({ initial, onClose }: { initial: AdminArticle; onClose: () => void }) {
  const toast = useToast();
  const { isDirty, href } = useAdmin();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(() => ({ ...initial, versions: { en: initial.versions.en ?? blankVersion(), bn: initial.versions.bn ?? blankVersion() } }) as AdminArticle);
  const [busy, setBusy] = useState<string | null>(null);
  const [publishLang, setPublishLang] = useState<Lang | null>(null);
  const [leave, setLeave] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Lang, string>>>({});

  const comparable = (a: AdminArticle) => JSON.stringify(LANGS.map((l) => a.versions[l] && { h: a.versions[l]!.headline, e: a.versions[l]!.excerpt, b: a.versions[l]!.body }));
  const dirty = comparable(draft) !== comparable({ ...saved, versions: { en: saved.versions.en ?? blankVersion(), bn: saved.versions.bn ?? blankVersion() } });
  useUnsavedChanges('translation', dirty);

  const edit = (l: Lang, patch: Partial<NonNullable<AdminArticle['versions'][Lang]>>) => {
    setDraft((d) => ({ ...d, versions: { ...d.versions, [l]: { ...d.versions[l]!, ...patch } } }));
    setErrors((e) => ({ ...e, [l]: undefined }));
  };

  /** Only languages with any content are persisted; an untouched blank version is not created. */
  const toSave = (): AdminArticle => {
    const versions: AdminArticle['versions'] = {};
    for (const l of LANGS) {
      const v = draft.versions[l]!;
      const existed = !!saved.versions[l];
      if (existed || v.headline.trim() || v.excerpt.trim() || v.body.trim()) versions[l] = { ...v, body: sanitizeHtml(v.body), headline: v.headline.trim() };
    }
    return { ...draft, versions };
  };

  const save = async (): Promise<AdminArticle | null> => {
    const next = toSave();
    const errs: Partial<Record<Lang, string>> = {};
    for (const l of LANGS) if (next.versions[l] && !next.versions[l]!.headline) errs[l] = 'Headline is required.';
    if (Object.keys(errs).length) { setErrors(errs); toast('Each version needs a headline.', 'error'); return null; }
    const result = await adminService.saveArticle(next, 'Translation saved');
    setSaved(result);
    setDraft({ ...result, versions: { en: result.versions.en ?? blankVersion(), bn: result.versions.bn ?? blankVersion() } });
    return result;
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (err) { toast(err instanceof Error ? err.message : 'Action failed.', 'error'); } finally { setBusy(null); }
  };

  const setStatus = (l: Lang, status: ArticleStatus) => run(`${status}-${l}`, async () => {
    const base = dirty || !saved.versions[l] ? await save() : saved;
    if (!base?.versions[l]) { if (base) toast(`Write the ${LANG_LABEL[l]} version first.`, 'error'); return; }
    if (status === 'published' && (!base.versions[l]!.excerpt.trim() || !base.versions[l]!.body.trim())) {
      toast(`Add an excerpt and body to the ${LANG_LABEL[l]} version before publishing.`, 'error');
      return;
    }
    const result = await adminService.setVersionStatus(base.id, l, status);
    setSaved(result);
    setDraft((d) => ({ ...d, versions: { ...d.versions, [l]: { ...d.versions[l]!, status: result.versions[l]!.status, publishedAt: result.versions[l]!.publishedAt } } }));
    toast(`${LANG_LABEL[l]} version ${status === 'published' ? 'published' : status === 'ready' ? 'marked ready' : 'moved to draft'}. The other language was not changed.`);
  });

  return (
    <>
      <PageHeader
        eyebrow="Side-by-side translation"
        title={headlineOf(saved)}
        description={<span className={s.inlineActions}>{categoryName(saved.category)} · <AdminLink to={`/articles/${saved.id}`}>Open full editor</AdminLink>{dirty && <Badge tone="amber" plain>Unsaved changes</Badge>}</span>}
        actions={
          <>
            <Button variant="ghost" onClick={() => (isDirty() ? setLeave(true) : onClose())}>Back to list</Button>
            <Button variant="primary" icon={<Save size={15} aria-hidden />} busy={busy === 'save'} disabled={!dirty || busy !== null} onClick={() => run('save', async () => { if (await save()) toast('Translation saved.'); })}>Save both</Button>
          </>
        }
      />
      <div className={s.stack}>
        <Notice tone="info">Publishing English does not publish Bangla, and vice versa. Each column has its own status and publish action.</Notice>
        <div className={lm.columns}>
          {LANGS.map((l) => {
            const v = draft.versions[l]!;
            const exists = !!saved.versions[l];
            return (
              <Card
                key={l}
                title={<span lang={l}>{LANG_LABEL[l]}</span>}
                subtitle={exists ? `Last edited ${formatDateTime(saved.versions[l]!.updatedAt)}` : 'Not created yet — start typing to add this version'}
                actions={<StatusBadge status={exists ? saved.versions[l]!.status : 'missing'} />}
                id={`col-${l}`}
              >
                <div className={s.stack} style={{ gap: 14 }}>
                  <Field label="Headline" required={exists} error={errors[l]} counter={{ value: v.headline.length, max: 120 }}>
                    {(p) => <TextArea {...p} rows={2} lang={l} value={v.headline} onChange={(e) => edit(l, { headline: e.target.value.replace(/\n/g, ' ') })} />}
                  </Field>
                  <Field label="Excerpt" counter={{ value: v.excerpt.length, max: 240 }}>
                    {(p) => <TextArea {...p} rows={3} lang={l} value={v.excerpt} onChange={(e) => edit(l, { excerpt: e.target.value })} />}
                  </Field>
                  <div className={ui.field}>
                    <span className={ui.label} id={`sbs-body-${l}`}>Body</span>
                    <RichTextEditor value={v.body} lang={l} labelId={`sbs-body-${l}`} onChange={(html) => edit(l, { body: html })} placeholder={l === 'bn' ? 'অনুবাদ লিখুন…' : 'Write the English version…'} />
                  </div>
                  <div className={s.inlineActions}>
                    {(!exists || saved.versions[l]!.status === 'draft') && <Button size="sm" busy={busy === `ready-${l}`} disabled={busy !== null} icon={<CheckCircle2 size={14} aria-hidden />} onClick={() => setStatus(l, 'ready')}>Mark ready</Button>}
                    {(!exists || saved.versions[l]!.status !== 'published') && <Button size="sm" variant="success" disabled={busy !== null} busy={busy === `published-${l}`} icon={<Send size={14} aria-hidden />} onClick={() => setPublishLang(l)}>Publish {LANG_LABEL[l]}</Button>}
                    {exists && saved.versions[l]!.status === 'published' && <Button size="sm" variant="ghost" disabled={busy !== null} busy={busy === `draft-${l}`} onClick={() => setStatus(l, 'draft')}>Unpublish</Button>}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
      <ConfirmDialog
        open={publishLang !== null}
        title={`Publish the ${publishLang ? LANG_LABEL[publishLang] : ''} version?`}
        tone="success"
        confirmLabel="Publish"
        message={publishLang && `Only the ${LANG_LABEL[publishLang]} version goes live. The ${LANG_LABEL[publishLang === 'en' ? 'bn' : 'en']} version keeps its current status.`}
        onCancel={() => setPublishLang(null)}
        onConfirm={() => { const l = publishLang!; setPublishLang(null); void setStatus(l, 'published'); }}
      />
      <ConfirmDialog
        open={leave}
        title="Discard unsaved translation?"
        message="Your edits in this side-by-side view have not been saved."
        confirmLabel="Discard and leave"
        onCancel={() => setLeave(false)}
        onConfirm={() => { setLeave(false); onClose(); window.history.replaceState(null, '', href('/languages')); }}
      />
    </>
  );
}
