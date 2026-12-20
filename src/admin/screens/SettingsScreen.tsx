'use client';

import { RotateCcw, Save } from 'lucide-react';
import { isEmail, isFacebookUrl, isXUrl } from '@/config/contact';
import { useMemo, useState } from 'react';
import { useUnsavedChanges } from '../components/shell/AdminContext';
import { AdminLink } from '../components/shell/AdminLink';
import { Badge, Button, Card, Checkbox, ConfirmDialog, EmptyState, ErrorState, Field, LoadingRows, PageHeader, Select, Tabs, TextArea, TextInput, ui, useToast } from '../components/ui';
import { adminService } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import { LANGS, LANG_LABEL, type Lang, type SiteSettings } from '../types';
import { attentionIssues, headlineOf } from '../utils';
import s from './screens.module.css';

type Section = 'general' | 'seo' | 'social' | 'articles';

export function SettingsScreen() {
  const data = useAsync(() => adminService.getSettings(), []);
  if (data.error) return <Card><ErrorState error={data.error} onRetry={data.reload} title="Settings could not load" /></Card>;
  if (data.loading || !data.data) return <Card><LoadingRows rows={8} label="Loading settings" /></Card>;
  return <SettingsForm initial={data.data} />;
}

function validate(v: SiteSettings): Record<string, string> {
  const e: Record<string, string> = {};
  if (!v.siteName.trim()) e.siteName = 'Site name is required.';
  if (!/^https:\/\/[^\s/]+\.[^\s]+$/.test(v.canonicalBase.replace(/\/$/, ''))) e.canonicalBase = 'Use a full https:// URL without a trailing path.';
  if (!v.titleTemplate.includes('%s')) e.titleTemplate = 'Include %s where the page title goes.';
  if (v.twitterHandle && !/^@\w{1,15}$/.test(v.twitterHandle)) e.twitterHandle = 'Use the @handle format.';
  if (v.facebookUrl && !isFacebookUrl(v.facebookUrl)) e.facebookUrl = 'Use a full https://www.facebook.com/… page link.';
  if (v.xUrl && !isXUrl(v.xUrl)) e.xUrl = 'Use a full https://x.com/… profile link.';
  if (v.contactEmail && !isEmail(v.contactEmail)) e.contactEmail = 'Enter a valid email address.';
  if (!Number.isInteger(v.articlesPerPage) || v.articlesPerPage < 5 || v.articlesPerPage > 100) e.articlesPerPage = 'Choose between 5 and 100.';
  for (const l of LANGS) {
    if (!v.seo[l].title.trim()) e[`seo.${l}.title`] = 'Default title is required.';
    if (v.seo[l].description.length > 160) e[`seo.${l}.description`] = 'Keep under 160 characters.';
  }
  return e;
}

function SettingsForm({ initial }: { initial: SiteSettings }) {
  const toast = useToast();
  const [saved, setSaved] = useState(initial);
  const [v, setV] = useState(initial);
  const [section, setSection] = useState<Section>('general');
  const [seoLang, setSeoLang] = useState<Lang>('en');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmIndex, setConfirmIndex] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  useUnsavedChanges('settings', dirty);

  const set = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => { setV((x) => ({ ...x, [key]: value })); setErrors((e) => ({ ...e, [key]: '' })); };
  const setSeo = (l: Lang, patch: Partial<SiteSettings['seo'][Lang]>) => { setV((x) => ({ ...x, seo: { ...x.seo, [l]: { ...x.seo[l], ...patch } } })); setErrors((e) => ({ ...e, [`seo.${l}.title`]: '', [`seo.${l}.description`]: '' })); };

  const save = async () => {
    const e = validate(v);
    setErrors(e);
    const keys = Object.keys(e);
    if (keys.length) {
      const first = keys[0]!;
      setSection(first.startsWith('seo.') ? 'seo' : ['twitterHandle', 'facebookUrl', 'xUrl', 'contactEmail', 'defaultOgImage'].includes(first) ? 'social' : 'general');
      if (first.startsWith('seo.')) setSeoLang(first.split('.')[1] as Lang);
      toast('Fix the highlighted fields before saving.', 'error');
      return;
    }
    setBusy(true);
    try {
      const result = await adminService.saveSettings(v);
      setSaved(result);
      setV(result);
      toast('Settings saved.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="System"
        title="SEO & Settings"
        description="Site-wide metadata, canonical URLs, social sharing and general preferences for both editions."
        actions={
          <>
            {dirty && <Badge tone="amber" plain>Unsaved changes</Badge>}
            <Button variant="ghost" icon={<RotateCcw size={15} aria-hidden />} disabled={!dirty || busy} onClick={() => setConfirmReset(true)}>Reset</Button>
            <Button variant="primary" icon={<Save size={15} aria-hidden />} disabled={!dirty} busy={busy} onClick={save}>Save settings</Button>
          </>
        }
      />
      <Card flush>
        <div style={{ padding: '0 12px' }}>
          <Tabs idPrefix="set" label="Settings sections" value={section} onChange={setSection} items={[
            { id: 'general', label: 'General' }, { id: 'seo', label: 'Site SEO' }, { id: 'social', label: 'Social sharing' }, { id: 'articles', label: 'Article SEO' },
          ]} />
        </div>
        <div id="set-panel" role="tabpanel" aria-labelledby={`set-tab-${section}`} style={{ padding: 18 }}>
          {section === 'general' && (
            <div className={ui.formGrid}>
              <Field label="Site name" required error={errors.siteName}>{(p) => <TextInput {...p} value={v.siteName} onChange={(e) => set('siteName', e.target.value)} />}</Field>
              <Field label="Tagline">{(p) => <TextInput {...p} value={v.tagline} onChange={(e) => set('tagline', e.target.value)} />}</Field>
              <Field label="Canonical base URL" required error={errors.canonicalBase} hint="All canonical and hreflang links are built from this origin.">{(p) => <TextInput {...p} type="url" value={v.canonicalBase} onChange={(e) => set('canonicalBase', e.target.value)} />}</Field>
              <Field label="Title template" required error={errors.titleTemplate} hint="%s is replaced by the page title.">{(p) => <TextInput {...p} value={v.titleTemplate} onChange={(e) => set('titleTemplate', e.target.value)} />}</Field>
              <Field label="Timezone">{(p) => <Select {...p} value={v.timezone} onChange={(e) => set('timezone', e.target.value)}><option value="Asia/Dhaka">Asia/Dhaka (GMT+6)</option><option value="UTC">UTC</option></Select>}</Field>
              <Field label="Default language">{(p) => <Select {...p} value={v.defaultLanguage} onChange={(e) => set('defaultLanguage', e.target.value as Lang)}>{LANGS.map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}</Select>}</Field>
              <Field label="Articles per listing page" error={errors.articlesPerPage}>{(p) => <TextInput {...p} type="number" min={5} max={100} value={v.articlesPerPage} onChange={(e) => set('articlesPerPage', Number(e.target.value))} />}</Field>
              <div className={ui.full} style={{ display: 'grid', gap: 10 }}>
                <Checkbox label="Allow search engines to index the public site" checked={v.allowIndexing} onChange={(e) => (e.target.checked ? set('allowIndexing', true) : setConfirmIndex(true))} />
                <Checkbox label="Show the content disclaimer" checked={v.showDemoDisclaimer} onChange={(e) => set('showDemoDisclaimer', e.target.checked)} />
              </div>
            </div>
          )}
          {section === 'seo' && (
            <div className={s.stack}>
              <Tabs idPrefix="seo-lang" label="Edition" value={seoLang} onChange={setSeoLang} items={LANGS.map((l) => ({ id: l, label: `${LANG_LABEL[l]} edition` }))} />
              <div className={ui.formGrid} id="seo-lang-panel" role="tabpanel">
                <Field label="Default title" required error={errors[`seo.${seoLang}.title`]} counter={{ value: v.seo[seoLang].title.length, max: 60 }}>{(p) => <TextInput {...p} lang={seoLang} value={v.seo[seoLang].title} onChange={(e) => setSeo(seoLang, { title: e.target.value })} />}</Field>
                <Field label="Open Graph locale">{(p) => <TextInput {...p} value={v.seo[seoLang].ogLocale} onChange={(e) => setSeo(seoLang, { ogLocale: e.target.value })} />}</Field>
                <Field label="Default description" className={ui.full} error={errors[`seo.${seoLang}.description`]} counter={{ value: v.seo[seoLang].description.length, max: 160 }}>{(p) => <TextArea {...p} lang={seoLang} rows={3} value={v.seo[seoLang].description} onChange={(e) => setSeo(seoLang, { description: e.target.value })} />}</Field>
                <Field label="Keywords" className={ui.full} hint="Comma separated.">{(p) => <TextInput {...p} lang={seoLang} value={v.seo[seoLang].keywords} onChange={(e) => setSeo(seoLang, { keywords: e.target.value })} />}</Field>
                <div className={ui.full}>
                  <p className={ui.label} style={{ margin: '0 0 6px' }}>Canonical and alternate links</p>
                  <code className={s.small} style={{ display: 'block', overflowWrap: 'anywhere' }}>
                    canonical: {v.canonicalBase.replace(/\/$/, '')}{seoLang === 'bn' ? '/bn' : ''}/…<br />
                    hreflang en: {v.canonicalBase.replace(/\/$/, '')}/… · bn: {v.canonicalBase.replace(/\/$/, '')}/bn/… · x-default: {v.defaultLanguage === 'bn' ? 'bn' : 'en'}
                  </code>
                </div>
              </div>
            </div>
          )}
          {section === 'social' && (
            <div className={ui.formGrid}>
              <Field label="Default share image" className={ui.full} hint="Used when an article has no featured image. 1200 × 630 recommended.">{(p) => <TextInput {...p} value={v.defaultOgImage} onChange={(e) => set('defaultOgImage', e.target.value)} />}</Field>
              {v.defaultOgImage && <div className={ui.full}><img src={v.defaultOgImage} alt="Default share image preview" style={{ maxWidth: 360, width: '100%', border: '1px solid var(--a-border)', borderRadius: 6 }} /></div>}
              <Field label="X (Twitter) handle" error={errors.twitterHandle}>{(p) => <TextInput {...p} value={v.twitterHandle} placeholder="@thenextnews" onChange={(e) => set('twitterHandle', e.target.value)} />}</Field>
              <Field label="Facebook page URL" error={errors.facebookUrl}>{(p) => <TextInput {...p} type="url" value={v.facebookUrl} onChange={(e) => set('facebookUrl', e.target.value)} />}</Field>
              <Field label="X profile URL" error={errors.xUrl} hint="Shown in the footer and contact page. Leave empty to hide.">{(p) => <TextInput {...p} type="url" value={v.xUrl ?? ''} onChange={(e) => set('xUrl', e.target.value)} />}</Field>
              <Field label="Public contact email" error={errors.contactEmail} hint="Shown to readers. Not used for staff sign-in or recovery.">{(p) => <TextInput {...p} type="email" value={v.contactEmail ?? ''} onChange={(e) => set('contactEmail', e.target.value)} />}</Field>
            </div>
          )}
          {section === 'articles' && <ArticleSeo />}
        </div>
      </Card>
      <ConfirmDialog open={confirmIndex} title="Stop search indexing?" message="Search engines will be asked not to index any public page once saved. Existing results may take weeks to recover after re-enabling." confirmLabel="Disable indexing" onCancel={() => setConfirmIndex(false)} onConfirm={() => { set('allowIndexing', false); setConfirmIndex(false); }} />
      <ConfirmDialog open={confirmReset} title="Reset unsaved changes?" message="All edits since the last save will be discarded." confirmLabel="Reset" onCancel={() => setConfirmReset(false)} onConfirm={() => { setV(saved); setErrors({}); setConfirmReset(false); }} />
    </>
  );
}

function ArticleSeo() {
  const list = useAsync(() => adminService.listArticles({ pageSize: 1000 }), []);
  const rows = useMemo(() => (list.data?.items ?? []).map((a) => ({ a, issues: attentionIssues(a).filter((i) => i.code === 'missing-seo' || i.code === 'missing-excerpt') })).filter((r) => r.issues.length), [list.data]);
  if (list.error) return <ErrorState error={list.error} onRetry={list.reload} />;
  if (list.loading) return <LoadingRows rows={4} />;
  if (!rows.length) return <EmptyState title="Every article has SEO metadata" text="Meta descriptions and excerpts are present in all language versions." />;
  return (
    <>
      <p className={s.small + ' ' + s.muted} style={{ marginTop: 0 }}>Per-article SEO is edited in the Article Editor. These versions are missing metadata:</p>
      <ul className={s.list}>
        {rows.map(({ a, issues }) => (
          <li key={a.id} className={s.listItem}>
            <div className={s.listMain}>
              <AdminLink to={`/articles/${a.id}`} className={s.listTitle}>{headlineOf(a)}</AdminLink>
              <div className={s.chips}>{issues.map((i) => <Badge key={i.code + (i.lang ?? '')} tone="amber" plain>{i.label}</Badge>)}</div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
