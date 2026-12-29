'use client';

import { CalendarClock, Columns2, Eye, ImagePlus, Monitor, Plus, Rows2, Save, Send, Smartphone, Trash2, Undo2, X } from 'lucide-react';
import { RevisionHistory, SharePanel } from '../components/editor/PublishTools';
import { useRouter } from 'next/navigation';
import { brand } from '@/config/brand';
import { useEffect, useId, useMemo, useState } from 'react';
import { AuthorField, AuthorOtherName } from '../components/editor/AuthorField';
import { ArticlePreview } from '../components/editor/ArticlePreview';
import { MediaPicker } from '../components/editor/MediaPicker';
import { RichTextEditor } from '../components/editor/RichTextEditor';
import ed from '../components/editor/editor.module.css';
import { useAdmin, useUnsavedChanges } from '../components/shell/AdminContext';
import { AdminLink } from '../components/shell/AdminLink';
import {
  Badge, Button, ButtonLink, Card, Checkbox, ConfirmDialog, EmptyState, ErrorState, Field, LoadingRows, Modal, Notice, PageHeader, Select, StatusBadge, Tabs, TextArea, TextInput, statusLabel, ui, useToast,
} from '../components/ui';
import { authorNameIn, findAuthor, type AuthorOption } from '@/lib/authorNames';
import { AdminServiceError, adminService, blankArticle, blankVersion, staffImageSrc } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import { LANGS, LANG_LABEL, type AdminArticle, type AdminCategory, type AdminTag, type ArticleStatus, type ArticleVersion, type Lang } from '../types';
import { attentionIssues, formatDateTime, fromDhakaInput, sanitizeHtml, slugify, stripHtml, toDhakaInput } from '../utils';
import { authorName } from './lookups';
import s from './screens.module.css';

/** True on screens wide enough for two editor columns. Starts false so server and first client render agree. */
function useWideScreen(query = '(min-width: 1100px)') {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [query]);
  return wide;
}

const TYPES: AdminArticle['type'][] = ['news', 'analysis', 'opinion', 'interview', 'feature', 'video', 'gallery'];
const LIMITS = { headline: 120, excerpt: 240, metaTitle: 60, metaDescription: 160 };

type Errors = Partial<Record<`${Lang}.${'headline' | 'excerpt' | 'body' | 'slug' | 'metaDescription' | 'scheduledFor'}` | 'category' | 'imageAlt', string>>;

interface EditorData {
  article: AdminArticle;
  categories: AdminCategory[];
  tags: AdminTag[];
  authors: AuthorOption[];
}

function validate(article: AdminArticle, lang: Lang, forPublish: boolean): Errors {
  const errors: Errors = {};
  const v = article.versions[lang];
  if (!v) return errors;
  if (!v.headline.trim()) errors[`${lang}.headline`] = 'Headline is required.';
  else if (v.headline.length > LIMITS.headline) errors[`${lang}.headline`] = `Keep headlines under ${LIMITS.headline} characters.`;
  if (v.excerpt.length > LIMITS.excerpt) errors[`${lang}.excerpt`] = `Keep the excerpt under ${LIMITS.excerpt} characters.`;
  if (v.seo.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.seo.slug)) errors[`${lang}.slug`] = 'Use lowercase letters, numbers and hyphens only.';
  if (forPublish) {
    if (!v.excerpt.trim()) errors[`${lang}.excerpt`] = 'An excerpt is required before publishing.';
    if (!stripHtml(v.body)) errors[`${lang}.body`] = 'Body text is required before publishing.';
    if (!v.seo.metaDescription.trim()) errors[`${lang}.metaDescription`] = 'Add a meta description before publishing.';
    if (!article.category) errors.category = 'Choose a category.';
    if (article.image?.src && !article.image.alt.trim()) errors.imageAlt = 'Alt text is required for the featured image.';
  }
  return errors;
}

export function EditorScreen({ id, initialLang = 'en' }: { id?: string; initialLang?: Lang }) {
  const { href } = useAdmin();
  const loader = useAsync<EditorData | null>(async () => {
    const [article, categories, tags, authors] = await Promise.all([
      id ? adminService.getArticle(id) : Promise.resolve(blankArticle(initialLang)),
      adminService.listCategories(),
      adminService.listTags(),
      adminService.listAuthors(),
    ]);
    return article ? { article, categories, tags, authors } : null;
  }, [id]);

  if (loader.error) return <Card><ErrorState error={loader.error} onRetry={loader.reload} title="The article could not load" /></Card>;
  if (loader.loading || loader.data === undefined) return <Card><LoadingRows rows={8} label="Loading editor" /></Card>;
  if (loader.data === null) {
    return (
      <Card>
        <EmptyState title="Article not found" text="It may have been deleted. Check the article list for the latest version." action={<ButtonLink href={href('/articles')} variant="primary">Back to articles</ButtonLink>} />
      </Card>
    );
  }
  return <Editor key={loader.data.article.id} data={loader.data} isNew={!id} initialLang={id ? (loader.data.article.versions.en ? 'en' : 'bn') : initialLang} />;
}

function Editor({ data, isNew, initialLang }: { data: EditorData; isNew: boolean; initialLang: Lang }) {
  const { href, navigate, can, principal } = useAdmin();
  const mayPublish = can('article.publish');
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const [saved, setSaved] = useState(data.article);
  const [draft, setDraft] = useState(data.article);
  const [lang, setLang] = useState<Lang>(initialLang);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<Lang | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [picker, setPicker] = useState(false);
  const [publishLang, setPublishLang] = useState<Lang | null>(null);
  const [scheduleLang, setScheduleLang] = useState<Lang | null>(null);
  const [scheduleAt, setScheduleAt] = useState('');
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [removeLang, setRemoveLang] = useState<Lang | null>(null);
  /** The author added last: its second-name field takes the focus, so both names can be typed in one go. */
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [authors, setAuthors] = useState(data.authors);
  const [tagInput, setTagInput] = useState('');
  const [isSaved, setIsSaved] = useState(!isNew);
  const [breakingHours, setBreakingHours] = useState('');
  // Desktop shows both languages side by side (the choice is remembered on this device); phones always use tabs.
  const wide = useWideScreen();
  const [sbsChoice, setSbsChoice] = useState(() => (typeof window === 'undefined' ? true : window.localStorage.getItem('tnn-editor-layout') !== 'tabs'));
  const sideBySide = wide && sbsChoice;
  const chooseLayout = (on: boolean) => {
    setSbsChoice(on);
    window.localStorage.setItem('tnn-editor-layout', on ? 'side-by-side' : 'tabs');
  };

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);
  useUnsavedChanges('article-editor', dirty);

  // Unsaved changes are mirrored to this tab's sessionStorage (cleared when the tab closes), so a lapsed session or
  // reload never loses work; the editor offers to restore them on return. Keys are per account and cleared on sign-out.
  const newKey = `tnn-draft:${principal.userId}:new`;
  const backupKey = isNew && !isSaved ? newKey : `tnn-draft:${principal.userId}:${data.article.id}`;
  const [restorable, setRestorable] = useState<AdminArticle | null>(() => {
    try {
      const kept = JSON.parse(window.sessionStorage.getItem(backupKey) ?? 'null') as { article: AdminArticle } | null;
      return kept && JSON.stringify(kept.article) !== JSON.stringify(data.article) ? kept.article : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!dirty) {
      if (!restorable) window.sessionStorage.removeItem(backupKey);
      return;
    }
    try { window.sessionStorage.setItem(backupKey, JSON.stringify({ article: draft })); } catch { /* storage full or disabled */ }
  }, [backupKey, dirty, draft, restorable]);
  const discardBackup = () => { window.sessionStorage.removeItem(backupKey); setRestorable(null); };

  const category = data.categories.find((c) => c.slug === draft.category);
  const issues = attentionIssues(draft);
  const v = draft.versions[lang];

  const update = (patch: Partial<AdminArticle>) => setDraft((d) => ({ ...d, ...patch }));
  const updateVersion = (l: Lang, patch: Partial<ArticleVersion>) => setDraft((d) => ({ ...d, versions: { ...d.versions, [l]: { ...d.versions[l]!, ...patch } } }));
  const updateSeo = (l: Lang, patch: Partial<ArticleVersion['seo']>) => setDraft((d) => ({ ...d, versions: { ...d.versions, [l]: { ...d.versions[l]!, seo: { ...d.versions[l]!.seo, ...patch } } } }));
  const clearError = (key: keyof Errors) => errors[key] && setErrors((e) => ({ ...e, [key]: undefined }));

  const prepared = (article: AdminArticle): AdminArticle => {
    const versions = { ...article.versions };
    for (const l of LANGS) {
      const ver = versions[l];
      if (!ver) continue;
      const slug = ver.seo.slug || slugify(article.versions.en?.headline || ver.headline) || article.id;
      const path = `/${article.category}${article.subcategory ? `/${article.subcategory}` : ''}/news/${slug}`;
      versions[l] = {
        ...ver,
        headline: ver.headline.trim(),
        excerpt: ver.excerpt.trim(),
        body: sanitizeHtml(ver.body),
        seo: { ...ver.seo, slug, canonicalUrl: ver.seo.canonicalUrl || `${brand.siteUrl}${l === 'bn' ? '/bn' : ''}${path}` },
      };
    }
    return { ...article, versions };
  };

  const persist = async (note: string): Promise<AdminArticle | null> => {
    const all = LANGS.reduce<Errors>((acc, l) => ({ ...acc, ...validate(draft, l, false) }), {});
    if (Object.values(all).some(Boolean)) {
      setErrors(all);
      const first = LANGS.find((l) => Object.keys(all).some((k) => k.startsWith(`${l}.`)));
      if (first) setLang(first);
      toast('Fix the highlighted fields before saving.', 'error');
      return null;
    }
    const result = await adminService.saveArticle(prepared(draft), note);
    setSaved(result);
    setDraft(result);
    setIsSaved(true);
    if (isNew) window.sessionStorage.removeItem(newKey);
    if (isNew) router.replace(href(`/articles/${result.id}`));
    return result;
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'The action failed. Try again.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const saveDraft = () => run('save', async () => {
    if (await persist('Content saved')) toast('Changes saved.');
  });

  const changeStatus = (l: Lang, status: ArticleStatus, scheduledFor?: string) => run(`${status}-${l}`, async () => {
    if (status === 'published' || status === 'scheduled' || status === 'ready') {
      const e = validate(draft, l, true);
      if (Object.values(e).some(Boolean)) {
        setErrors(e);
        setLang(l);
        toast(`The ${LANG_LABEL[l]} version is not ready: ${Object.values(e).filter(Boolean)[0]}`, 'error');
        return;
      }
    }
    const savedArticle = dirty || !isSaved ? await persist('Content saved') : saved;
    if (!savedArticle) return;
    // The version text the user has in front of them: the server refuses if someone edited it since.
    const result = await adminService.setVersionStatus(savedArticle.id, l, status, scheduledFor, savedArticle.versions[l]?.updatedAt);
    setSaved(result);
    setDraft(result);
    const name = l === 'bn' ? 'Bangla' : 'English';
    toast(status === 'published' ? `${name} version published.` : status === 'scheduled' ? `${name} version scheduled for ${formatDateTime(scheduledFor)}.` : status === 'ready' ? `${name} version submitted for review.` : `${name} version moved to draft.`);
  });

  const setBreaking = (active: boolean) => run(active ? 'breaking-on' : 'breaking-off', async () => {
    const until = active && breakingHours ? new Date(Date.now() + Number(breakingHours) * 3_600_000).toISOString() : undefined;
    const result = await adminService.setBreaking(saved.id, active, until);
    setSaved(result);
    setDraft((d) => ({ ...d, breaking: result.breaking, updatedAt: result.updatedAt }));
    toast(active ? 'Breaking-news banner is on.' : 'Breaking-news banner removed.');
  });

  /** Approve & Publish both languages in one action. Each version is checked first so nothing goes live half-ready. */
  const publishBoth = () => run('published-both', async () => {
    const targets = LANGS.filter((l) => draft.versions[l] && draft.versions[l]!.status !== 'published');
    for (const l of targets) {
      const e = validate(draft, l, true);
      if (Object.values(e).some(Boolean)) {
        setErrors(e);
        setLang(l);
        toast(`The ${LANG_LABEL[l]} version is not ready: ${Object.values(e).filter(Boolean)[0]}`, 'error');
        return;
      }
    }
    let current = dirty || !isSaved ? await persist('Content saved') : saved;
    if (!current) return;
    for (const l of targets) current = await adminService.setVersionStatus(current.id, l, 'published', undefined, current.versions[l]?.updatedAt);
    setSaved(current);
    setDraft(current);
    toast('English and Bangla versions published.');
  });

  const author = authors.find((a) => a.id === draft.authorId);
  const creditName = author?.name ?? authorName(draft.authorId);

  /** Stores a new author at once and credits it. Only `authorId` of the draft changes, so unsaved text is untouched. */
  const createAuthor = async (name: string) => {
    // Holds back saving meanwhile: a save that finished later would put the previous author back.
    setBusy('author');
    try {
      const created = await adminService.createAuthor(name);
      setAuthors((list) => [...list, created]);
      update({ authorId: created.id });
      setJustAdded(created.id);
      toast(`${created.name} added to the author list.`);
    } catch (err) {
      if (!(err instanceof AdminServiceError) || err.code !== 'conflict') throw err;
      // Someone added the same name after this page loaded: use theirs.
      const list = await adminService.listAuthors();
      const existing = findAuthor(list, name);
      if (!existing) throw err;
      setAuthors(list);
      update({ authorId: existing.id });
      toast(`${existing.name} was already in the author list and is now selected.`);
    } finally {
      setBusy(null);
    }
  };

  const saveOtherName = async (id: string, otherName: string) => {
    const updated = await adminService.setAuthorOtherName(id, otherName);
    setAuthors((list) => list.map((a) => (a.id === id ? updated : a)));
    toast(`Saved: ${updated.name} / ${updated.otherName}.`);
  };

  const addTag = (slug: string) => {
    if (!slug || draft.tags.includes(slug)) return;
    update({ tags: [...draft.tags, slug] });
    setTagInput('');
  };

  const addLanguage = (l: Lang) => {
    setDraft((d) => ({ ...d, versions: { ...d.versions, [l]: blankVersion() } }));
    setLang(l);
  };

  const submitSchedule = () => {
    const iso = fromDhakaInput(scheduleAt);
    if (!iso || new Date(iso).getTime() <= Date.now() + 60_000) {
      setScheduleError('Choose a time at least one minute in the future (Asia/Dhaka).');
      return;
    }
    const l = scheduleLang!;
    setScheduleLang(null);
    void changeStatus(l, 'scheduled', iso);
  };

  const seoCard = (l: Lang) => {
    const ver = draft.versions[l];
    if (!ver) return null;
    return (
            <Card title={`SEO · ${LANG_LABEL[l]}`} subtitle="Search and social metadata for this language version" id={`article-seo-${l}`}>
              <div className={ui.formGrid}>
                <Field label="Meta title" counter={{ value: (ver.seo.metaTitle || ver.headline).length, max: LIMITS.metaTitle }} hint="Defaults to the headline.">
                  {(p) => <TextInput {...p} lang={l} value={ver.seo.metaTitle} placeholder={ver.headline} onChange={(e) => updateSeo(l, { metaTitle: e.target.value })} />}
                </Field>
                <Field label="URL slug" error={errors[`${l}.slug`]} hint="Generated from the English headline if empty.">
                  {(p) => <TextInput {...p} value={ver.seo.slug} placeholder={slugify(draft.versions.en?.headline || ver.headline)} onChange={(e) => { updateSeo(l, { slug: e.target.value }); clearError(`${l}.slug`); }} />}
                </Field>
                <Field label="Meta description" className={ui.full} error={errors[`${l}.metaDescription`]} counter={{ value: ver.seo.metaDescription.length, max: LIMITS.metaDescription }}>
                  {(p) => <TextArea {...p} lang={l} rows={2} value={ver.seo.metaDescription} onChange={(e) => { updateSeo(l, { metaDescription: e.target.value }); clearError(`${l}.metaDescription`); }} />}
                </Field>
                <Field label="Canonical URL" className={ui.full} hint="Leave empty to use the article’s own URL.">
                  {(p) => <TextInput {...p} type="url" value={ver.seo.canonicalUrl} onChange={(e) => updateSeo(l, { canonicalUrl: e.target.value })} />}
                </Field>
                <Field label="Social title">
                  {(p) => <TextInput {...p} lang={l} value={ver.seo.ogTitle} placeholder={ver.headline} onChange={(e) => updateSeo(l, { ogTitle: e.target.value })} />}
                </Field>
                <Field label="Social description">
                  {(p) => <TextInput {...p} lang={l} value={ver.seo.ogDescription} placeholder={ver.excerpt} onChange={(e) => updateSeo(l, { ogDescription: e.target.value })} />}
                </Field>
                <div className={ui.full}>
                  <Checkbox label="Hide this version from search engines (noindex)" checked={ver.seo.noIndex} onChange={(e) => updateSeo(l, { noIndex: e.target.checked })} />
                </div>
                <div className={`${ed.serp} ${ui.full}`} aria-label="Search result preview" lang={l}>
                  <div className={ed.serpUrl}>thenextnews · {l === 'bn' ? 'bn › ' : ''}{draft.category} › {ver.seo.slug || slugify(draft.versions.en?.headline || ver.headline) || '…'}</div>
                  <p className={ed.serpTitle}>{(ver.seo.metaTitle || ver.headline || 'Headline').slice(0, 70)} | The Next News</p>
                  <p className={ed.serpDesc}>{(ver.seo.metaDescription || ver.excerpt || 'Meta description').slice(0, 170)}</p>
                </div>
              </div>
            </Card>
    );
  };

  const versionFields = (l: Lang) => {
    const ver = draft.versions[l];
    const bodyLabelId = `${uid}-${l}-body-label`;
    if (!ver) {
      return (
        <div className={ed.missingLang}>
          <p>This article has no {l === 'bn' ? 'Bangla' : 'English'} version. Each language is written and published separately.</p>
          <div className={s.inlineActions}>
            <Button variant="primary" icon={<Plus size={15} aria-hidden />} onClick={() => addLanguage(l)}>Add {LANG_LABEL[l]} version</Button>
          </div>
        </div>
      );
    }
    return (
      <div className={ed.fields}>
        <Field label="Headline" required error={errors[`${l}.headline`]} counter={{ value: ver.headline.length, max: LIMITS.headline }}>
          {(p) => <TextArea {...p} lang={l} className={ed.headlineInput} rows={2} value={ver.headline} placeholder={l === 'bn' ? 'শিরোনাম লিখুন' : 'Write a clear, specific headline'} onChange={(e) => { updateVersion(l, { headline: e.target.value.replace(/\n/g, ' ') }); clearError(`${l}.headline`); }} />}
        </Field>
        <Field label="Excerpt" hint="Shown on cards, in search results and social previews." error={errors[`${l}.excerpt`]} counter={{ value: ver.excerpt.length, max: LIMITS.excerpt }}>
          {(p) => <TextArea {...p} lang={l} rows={3} value={ver.excerpt} onChange={(e) => { updateVersion(l, { excerpt: e.target.value }); clearError(`${l}.excerpt`); }} />}
        </Field>
        <div className={ui.field}>
          <span className={ui.label} id={bodyLabelId}>Body</span>
          <RichTextEditor value={ver.body} lang={l} labelId={bodyLabelId} invalid={!!errors[`${l}.body`]} placeholder={l === 'bn' ? 'প্রতিবেদন লিখুন…' : 'Write the story…'} onChange={(html) => { updateVersion(l, { body: html }); clearError(`${l}.body`); }} />
          {errors[`${l}.body`] && <span className={ui.error} role="alert">{errors[`${l}.body`]}</span>}
        </div>
      </div>
    );
  };


  return (
    <>
      {restorable && (
        <Notice tone="warning">
          This tab kept unsaved changes to this article from before you were signed out or reloaded.{' '}
          <Button size="sm" variant="primary" onClick={() => { setDraft(restorable); setRestorable(null); }}>Restore changes</Button>{' '}
          <Button size="sm" onClick={discardBackup}>Discard</Button>
        </Notice>
      )}
      <PageHeader
        eyebrow={isNew && !isSaved ? 'New article' : `Article ${draft.id}`}
        title={draft.versions.en?.headline || draft.versions.bn?.headline || 'Untitled article'}
        description={
          <span className={s.inlineActions}>
            {LANGS.map((l) => <StatusBadge key={l} prefix={l.toUpperCase()} status={draft.versions[l]?.status ?? 'missing'} />)}
            {dirty ? <Badge tone="amber" plain>Unsaved changes</Badge> : isSaved ? <span className={s.small}>All changes saved</span> : null}
          </span>
        }
        actions={
          <>
            <Button onClick={() => navigate(href('/articles'))} variant="ghost">Back to list</Button>
            {dirty && isSaved && <Button icon={<Undo2 size={15} aria-hidden />} onClick={() => { setDraft(saved); setErrors({}); }}>Discard changes</Button>}
            <Button icon={<Eye size={15} aria-hidden />} onClick={() => setPreview(lang)} disabled={!v}>Preview</Button>
            <Button variant="primary" icon={<Save size={15} aria-hidden />} onClick={saveDraft} busy={busy === 'save'} disabled={(!dirty && isSaved) || busy !== null}>
              {isSaved ? 'Save changes' : 'Save draft'}
            </Button>
          </>
        }
      />

      <div className={`${ed.layout} ${sideBySide ? ed.layoutWide : ''}`}>
        <div className={s.stack}>
          {issues.length > 0 && (
            <Notice tone="warning">
              <strong>Before publishing:</strong> {issues.map((i) => i.label).join(' · ')}
            </Notice>
          )}
          <Card flush>
            <div className={ed.langHeader}>
              {sideBySide ? (
                <p className={ed.sbsTitle}><Columns2 size={15} aria-hidden /> English and Bangla side by side</p>
              ) : (
                <Tabs
                  idPrefix={`${uid}-lang`}
                  label="Language version"
                  value={lang}
                  onChange={setLang}
                  items={LANGS.map((l) => ({ id: l, label: <span lang={l}>{LANG_LABEL[l]}{!draft.versions[l] && ' (missing)'}</span> }))}
                />
              )}
              <span className={s.inlineActions}>
                {wide && (
                  <Button size="sm" variant="ghost" icon={sideBySide ? <Rows2 size={14} aria-hidden /> : <Columns2 size={14} aria-hidden />} onClick={() => chooseLayout(!sbsChoice)} aria-pressed={sideBySide} data-testid="toggle-side-by-side">
                    {sideBySide ? 'One language at a time' : 'Side by side'}
                  </Button>
                )}
                {!sideBySide && v && Object.keys(draft.versions).length > 1 && (
                  <Button size="sm" variant="ghost" icon={<Trash2 size={14} aria-hidden />} onClick={() => setRemoveLang(lang)}>Remove {LANG_LABEL[lang]}</Button>
                )}
              </span>
            </div>
            {sideBySide ? (
              <div className={ed.sbsGrid} data-testid="side-by-side">
                {LANGS.map((l) => (
                  <section key={l} className={ed.sbsColumn} aria-label={`${LANG_LABEL[l]} version`}>
                    <div className={ed.sbsHead}>
                      <strong lang={l}>{LANG_LABEL[l]}</strong>
                      <StatusBadge status={draft.versions[l]?.status ?? 'missing'} />
                      {draft.versions[l] && Object.keys(draft.versions).length > 1 && (
                        <Button size="sm" variant="ghost" iconOnly icon={<Trash2 size={14} aria-hidden />} onClick={() => setRemoveLang(l)}>{`Remove ${LANG_LABEL[l]}`}</Button>
                      )}
                    </div>
                    {versionFields(l)}
                  </section>
                ))}
              </div>
            ) : (
              <div id={`${uid}-lang-panel`} role="tabpanel" aria-labelledby={`${uid}-lang-tab-${lang}`}>
                {versionFields(lang)}
              </div>
            )}
          </Card>

          {(sideBySide ? LANGS : [lang]).map((l) => <div key={l}>{seoCard(l)}</div>)}
        </div>

        <aside className={ed.side} aria-label="Article settings">
          <Card title="Publishing" subtitle="Each language is published independently." id="publishing">
            {LANGS.map((l) => {
              const ver = draft.versions[l];
              return (
                <div key={l} className={ed.pubLang}>
                  <div className={ed.pubHead}>
                    <strong lang={l}>{LANG_LABEL[l]}</strong>
                    <StatusBadge status={ver?.status ?? 'missing'} />
                  </div>
                  {!ver ? (
                    <Button size="sm" icon={<Plus size={14} aria-hidden />} onClick={() => addLanguage(l)}>Add version</Button>
                  ) : (
                    <>
                      <p className={ed.pubMeta}>
                        {ver.status === 'published' ? `Live since ${formatDateTime(ver.publishedAt)}` : ver.status === 'scheduled' ? `Goes live ${formatDateTime(ver.scheduledFor)}` : `Last edited ${formatDateTime(ver.updatedAt)}`}
                      </p>
                      {ver.status === 'changes_requested' && ver.reviewNote && (
                        <Notice tone="warning">
                          <strong>The editor asked for changes: </strong><span data-testid="editor-review-note">{ver.reviewNote}</span>
                        </Notice>
                      )}
                      <div className={ed.pubButtons}>
                        {mayPublish && ver.status !== 'published' && <Button size="sm" variant="success" icon={<Send size={14} aria-hidden />} busy={busy === `published-${l}`} disabled={busy !== null} onClick={() => setPublishLang(l)}>{ver.status === 'ready' ? 'Approve & Publish' : 'Publish'}</Button>}
                        {mayPublish && ver.status !== 'published' && <Button size="sm" icon={<CalendarClock size={14} aria-hidden />} disabled={busy !== null} onClick={() => { setScheduleLang(l); setScheduleError(null); setScheduleAt(toDhakaInput(ver.scheduledFor ?? new Date(Date.now() + 3_600_000).toISOString())); }}>{ver.status === 'scheduled' ? 'Reschedule' : 'Schedule'}</Button>}
                        {(ver.status === 'draft' || ver.status === 'changes_requested') && <Button size="sm" variant={mayPublish ? 'ghost' : 'primary'} icon={mayPublish ? undefined : <Send size={14} aria-hidden />} busy={busy === `ready-${l}`} disabled={busy !== null} onClick={() => changeStatus(l, 'ready')}>{ver.status === 'changes_requested' ? 'Resubmit for review' : 'Submit for review'}</Button>}
                        {ver.status !== 'draft' && (mayPublish || ver.status === 'ready') && <Button size="sm" variant="ghost" busy={busy === `draft-${l}`} disabled={busy !== null} onClick={() => changeStatus(l, 'draft')}>{ver.status === 'published' ? 'Unpublish' : ver.status === 'ready' && !mayPublish ? 'Withdraw' : 'Back to draft'}</Button>}
                        <Button size="sm" variant="ghost" icon={<Eye size={14} aria-hidden />} onClick={() => setPreview(l)}>Preview</Button>
                      </div>
                      {ver.status === 'published' && saved.versions[l]?.status === 'published' && <SharePanel version={saved.versions[l]!} lang={l} />}
                    </>
                  )}
                </div>
              );
            })}
          </Card>

          {mayPublish && LANGS.every((l) => draft.versions[l]) && LANGS.some((l) => draft.versions[l]!.status !== 'published') && (
            <Card>
              <Button variant="success" icon={<Send size={15} aria-hidden />} busy={busy === 'published-both'} disabled={busy !== null} onClick={publishBoth} data-testid="publish-both">
                Approve &amp; Publish both languages
              </Button>
            </Card>
          )}

          <Card title="Breaking news" id="breaking">
            {saved.breaking?.active ? (
              <div className={s.stack} style={{ gap: 8 }}>
                <Badge tone="red">Live in the breaking banner{saved.breaking.expiresAt ? ` until ${formatDateTime(saved.breaking.expiresAt)}` : ''}</Badge>
                {mayPublish && <Button size="sm" variant="danger" busy={busy === 'breaking-off'} disabled={busy !== null} onClick={() => setBreaking(false)} data-testid="breaking-off">Remove now</Button>}
              </div>
            ) : mayPublish ? (
              <div className={s.stack} style={{ gap: 8 }}>
                {saved.breaking?.requested && <Badge tone="amber">The writer asked for breaking-news priority</Badge>}
                <Field label="Show until">
                  {(p) => (
                    <Select {...p} value={breakingHours} onChange={(e) => setBreakingHours(e.target.value)}>
                      <option value="">Until I remove it</option>
                      <option value="1">1 hour</option>
                      <option value="3">3 hours</option>
                      <option value="6">6 hours</option>
                      <option value="24">24 hours</option>
                    </Select>
                  )}
                </Field>
                <Button size="sm" variant="primary" busy={busy === 'breaking-on'} disabled={busy !== null || !LANGS.some((l) => saved.versions[l]?.status === 'published')} onClick={() => setBreaking(true)} data-testid="breaking-on">Show as breaking news</Button>
                {!LANGS.some((l) => saved.versions[l]?.status === 'published') && <span className={s.small}>Publish the story first.</span>}
              </div>
            ) : (
              <Checkbox
                label="Request breaking-news priority"
                checked={Boolean(draft.breaking?.requested)}
                onChange={(e) => update({ breaking: { ...(draft.breaking ?? {}), requested: e.target.checked } })}
              />
            )}
          </Card>

          <Card title="Featured image" id="featured-image">
            <div className={ed.imageBox}>
              {draft.image?.src ? <img src={staffImageSrc(draft.image.src)} alt={draft.image.alt} className={ed.imagePreview} style={draft.image.focal ? { objectPosition: `${draft.image.focal.x * 100}% ${draft.image.focal.y * 100}%` } : undefined} /> : (
                <div className={ed.imageEmpty}><ImagePlus size={22} aria-hidden /> No featured image</div>
              )}
              <div className={s.inlineActions}>
                <Button size="sm" icon={<ImagePlus size={14} aria-hidden />} onClick={() => setPicker(true)}>{draft.image?.src ? 'Replace' : 'Choose image'}</Button>
                {draft.image?.src && <Button size="sm" variant="ghost" icon={<X size={14} aria-hidden />} onClick={() => update({ image: null })}>Remove</Button>}
              </div>
              {draft.image?.src && (
                <>
                  <Field label="Alt text" required error={errors.imageAlt} hint="Describe the image for screen-reader users.">
                    {(p) => <TextInput {...p} value={draft.image!.alt} onChange={(e) => { update({ image: { ...draft.image!, alt: e.target.value } }); clearError('imageAlt'); }} />}
                  </Field>
                  <Field label="Alt text (Bangla)" hint="Used on the Bangla page. Leave empty to use the English alt text.">
                    {(p) => <TextInput {...p} lang="bn" value={draft.image!.altBn ?? ''} onChange={(e) => update({ image: { ...draft.image!, altBn: e.target.value } })} />}
                  </Field>
                  <Field label="Caption">
                    {(p) => <TextArea {...p} rows={2} value={draft.image!.caption} onChange={(e) => update({ image: { ...draft.image!, caption: e.target.value } })} />}
                  </Field>
                  <Field label="Caption (Bangla)">
                    {(p) => <TextArea {...p} lang="bn" rows={2} value={draft.image!.captionBn ?? ''} onChange={(e) => update({ image: { ...draft.image!, captionBn: e.target.value } })} />}
                  </Field>
                  <Field label="Credit">
                    {(p) => <TextInput {...p} value={draft.image!.credit} placeholder="Photographer / agency" onChange={(e) => update({ image: { ...draft.image!, credit: e.target.value } })} />}
                  </Field>
                </>
              )}
            </div>
          </Card>

          <Card title="Classification" id="classification">
            <div className={s.stack} style={{ gap: 14 }}>
              <Field label="Category" required error={errors.category}>
                {(p) => (
                  <Select {...p} value={draft.category} onChange={(e) => { update({ category: e.target.value, subcategory: undefined }); clearError('category'); }}>
                    {data.categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Subcategory">
                {(p) => (
                  <Select {...p} value={draft.subcategory ?? ''} onChange={(e) => update({ subcategory: e.target.value || undefined })} disabled={!category?.subcategories.length}>
                    <option value="">None</option>
                    {category?.subcategories.map((sc) => <option key={sc.slug} value={sc.slug}>{sc.name}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Story type">
                {(p) => (
                  <Select {...p} value={draft.type} onChange={(e) => update({ type: e.target.value as AdminArticle['type'] })}>
                    {TYPES.map((t) => <option key={t} value={t}>{t[0]!.toUpperCase() + t.slice(1)}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Headline prefix" hint="Red label such as “Analysis” or “Interview”.">
                {(p) => <TextInput {...p} value={draft.prefix ?? ''} onChange={(e) => update({ prefix: e.target.value || undefined })} />}
              </Field>
              <AuthorField authors={authors} value={draft.authorId} selectedName={creditName} onSelect={(authorId) => update({ authorId })} onCreate={can('author.create') ? createAuthor : undefined} />
              {author?.added && can('author.create') && <AuthorOtherName key={author.id} author={author} autoFocus={justAdded === author.id} onSave={(name) => saveOtherName(author.id, name)} />}
              <Field label="Tags">
                {(p) => (
                  <Select {...p} value={tagInput} onChange={(e) => addTag(e.target.value)}>
                    <option value="">Add a tag…</option>
                    {data.tags.filter((t) => !draft.tags.includes(t.slug)).map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
                  </Select>
                )}
              </Field>
              {draft.tags.length > 0 ? (
                <div className={ed.tagList}>
                  {draft.tags.map((slug) => (
                    <span key={slug} className={ed.tagChip}>
                      {data.tags.find((t) => t.slug === slug)?.name ?? slug}
                      <button type="button" onClick={() => update({ tags: draft.tags.filter((t) => t !== slug) })} aria-label={`Remove tag ${slug}`}><X size={12} aria-hidden /></button>
                    </span>
                  ))}
                </div>
              ) : <span className={s.small + ' ' + s.muted}>No tags yet.</span>}
            </div>
          </Card>

          {isSaved && (
            <RevisionHistory
              articleId={draft.id}
              refreshKey={saved.updatedAt}
              onRestore={(l, version) => {
                // Loaded as an unsaved change: saving it keeps the current text as another revision, so nothing is lost.
                setDraft((d) => ({ ...d, versions: { ...d.versions, [l]: { ...(d.versions[l] ?? version), headline: version.headline, excerpt: version.excerpt, body: version.body, seo: version.seo } } }));
                setLang(l);
                toast(`Earlier ${LANG_LABEL[l]} text loaded. Review it, then save.`);
              }}
            />
          )}

          {isSaved && (
            <Card title="Record" id="record">
              <dl className={ed.infoList}>
                <dt>ID</dt><dd>{draft.id}</dd>
                <dt>Source</dt><dd>{draft.origin === 'site' ? 'Live demo site' : 'Newsroom'}</dd>
                <dt>Created</dt><dd>{formatDateTime(draft.createdAt)}</dd>
                <dt>Updated</dt><dd>{formatDateTime(saved.updatedAt)}</dd>
                <dt>Full preview</dt><dd><AdminLink to={`/articles/${draft.id}/preview`}>Open preview page</AdminLink></dd>
              </dl>
            </Card>
          )}
        </aside>
      </div>

      <MediaPicker
        open={picker}
        onClose={() => setPicker(false)}
        onPick={(m) => {
          update({ image: { mediaId: m.id, src: m.src, alt: m.alt, caption: m.caption, credit: m.credit, altBn: m.altBn ?? '', captionBn: m.captionBn ?? '', ...(m.focal ? { focal: m.focal } : {}) } });
          clearError('imageAlt');
          setPicker(false);
        }}
      />

      <Modal
        open={preview !== null}
        onClose={() => setPreview(null)}
        title={`Preview · ${preview ? LANG_LABEL[preview] : ''}${dirty ? ' (unsaved draft)' : ''}`}
        wide
      >
        <div className={ed.previewBar}>
          <Tabs idPrefix={`${uid}-pl`} label="Preview language" value={preview ?? 'en'} onChange={(l) => setPreview(l)} items={LANGS.map((l) => ({ id: l, label: LANG_LABEL[l] }))} />
          <div className={s.inlineActions}>
            <Button size="sm" variant={previewDevice === 'desktop' ? 'primary' : 'secondary'} icon={<Monitor size={14} aria-hidden />} onClick={() => setPreviewDevice('desktop')} aria-pressed={previewDevice === 'desktop'}>Desktop</Button>
            <Button size="sm" variant={previewDevice === 'mobile' ? 'primary' : 'secondary'} icon={<Smartphone size={14} aria-hidden />} onClick={() => setPreviewDevice('mobile')} aria-pressed={previewDevice === 'mobile'}>Mobile</Button>
          </div>
        </div>
        <div className={`${ed.previewFrame} ${previewDevice === 'mobile' ? ed.previewFrameMobile : ''}`}>
          {preview && <ArticlePreview article={prepared(draft)} lang={preview} categoryLabel={preview === 'bn' ? category?.nameBn ?? draft.category : category?.name ?? draft.category} author={author ? authorNameIn(author, preview) : creditName} />}
        </div>
      </Modal>

      <ConfirmDialog
        open={publishLang !== null}
        title={`Publish the ${publishLang ? LANG_LABEL[publishLang] : ''} version?`}
        tone="success"
        confirmLabel="Publish now"
        message={publishLang && (
          <>
            <p style={{ marginTop: 0 }}>It will go live immediately{dirty ? ' and your unsaved changes will be saved first' : ''}.</p>
            {LANGS.filter((l) => l !== publishLang).map((other) => (
              <p key={other} style={{ marginBottom: 0 }}>
                The {LANG_LABEL[other]} version {draft.versions[other] ? `stays ${statusLabel(draft.versions[other]!.status).toLowerCase()}` : 'does not exist yet'} — it is not published automatically.
              </p>
            ))}
          </>
        )}
        onCancel={() => setPublishLang(null)}
        onConfirm={() => { const l = publishLang!; setPublishLang(null); void changeStatus(l, 'published'); }}
      />

      <Modal
        open={scheduleLang !== null}
        onClose={() => setScheduleLang(null)}
        title={`Schedule the ${scheduleLang ? LANG_LABEL[scheduleLang] : ''} version`}
        footer={<><Button onClick={() => setScheduleLang(null)}>Cancel</Button><Button variant="primary" icon={<CalendarClock size={15} aria-hidden />} onClick={submitSchedule}>Schedule</Button></>}
      >
        <Field label="Publish at (Asia/Dhaka)" required error={scheduleError}>
          {(p) => <TextInput {...p} type="datetime-local" value={scheduleAt} onChange={(e) => { setScheduleAt(e.target.value); setScheduleError(null); }} data-autofocus />}
        </Field>
      </Modal>

      <ConfirmDialog
        open={removeLang !== null}
        title={`Remove the ${removeLang ? LANG_LABEL[removeLang] : ''} version?`}
        message="The headline, body and SEO fields for this language will be removed when you save. The other language is not affected."
        confirmLabel="Remove version"
        onCancel={() => setRemoveLang(null)}
        onConfirm={() => {
          const l = removeLang!;
          setDraft((d) => { const versions = { ...d.versions }; delete versions[l]; return { ...d, versions }; });
          setLang(LANGS.find((x) => x !== l)!);
          setRemoveLang(null);
        }}
      />
    </>
  );
}
