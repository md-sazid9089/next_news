'use client';

import { ArrowDown, ArrowUp, Eye, GripVertical, Monitor, RefreshCw, Save, Send, Smartphone, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { StoryPicker } from '../components/editor/StoryPicker';
import { useUnsavedChanges } from '../components/shell/AdminContext';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, LoadingRows, Modal, Notice, PageHeader, Switch, Tabs, useToast } from '../components/ui';
import { adminService } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import { LANGS, LANG_LABEL, type AdminArticle, type HomepageConfig, type Lang } from '../types';
import { formatDateTime, headlineOf } from '../utils';
import hp from './homepage.module.css';
import s from './screens.module.css';

type Device = 'desktop' | 'mobile';

export function HomepageScreen() {
  const data = useAsync(async () => {
    const [config, articles] = await Promise.all([adminService.getHomepage(), adminService.listArticles({ pageSize: 500 })]);
    return { config, articles: Object.fromEntries(articles.items.map((a) => [a.id, a])) as Record<string, AdminArticle> };
  }, []);
  if (data.error) return <Card><ErrorState error={data.error} onRetry={data.reload} title="Homepage layout could not load" /></Card>;
  if (data.loading || !data.data) return <Card><LoadingRows rows={8} label="Loading homepage layout" /></Card>;
  return <HomepageManager initial={data.data.config} articles={data.data.articles} />;
}

function HomepageManager({ initial, articles: initialArticles }: { initial: HomepageConfig; articles: Record<string, AdminArticle> }) {
  const toast = useToast();
  const [saved, setSaved] = useState(initial);
  const [config, setConfig] = useState(initial);
  const [articles, setArticles] = useState(initialArticles);
  const [lang, setLang] = useState<Lang>('en');
  const [device, setDevice] = useState<Device>('desktop');
  const [selected, setSelected] = useState(initial.desktopOrder[2] ?? initial.desktopOrder[0]!);
  const [picking, setPicking] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const dirty = useMemo(() => JSON.stringify(config) !== JSON.stringify(saved), [config, saved]);
  const unpublished = saved.updatedAt !== saved.publishedAt;
  useUnsavedChanges('homepage', dirty);

  const orderKey = device === 'desktop' ? 'desktopOrder' : 'mobileOrder';
  const order = config[orderKey];
  const section = config.sections[selected]!;

  const move = (id: string, to: number) => setConfig((c) => {
    const list = [...c[orderKey]];
    const from = list.indexOf(id);
    if (from === -1 || to < 0 || to >= list.length) return c;
    list.splice(from, 1);
    list.splice(to, 0, id);
    return { ...c, [orderKey]: list };
  });

  const patchSection = (id: string, patch: Partial<HomepageConfig['sections'][string]>) =>
    setConfig((c) => ({ ...c, sections: { ...c.sections, [id]: { ...c.sections[id]!, ...patch } } }));

  const setSlot = (slotId: string, articleId: string | null) => patchSection(selected, { slots: section.slots.map((sl) => (sl.id === slotId ? { ...sl, articleId } : sl)) });
  const swapSlots = (i: number, j: number) => {
    if (j < 0 || j >= section.slots.length) return;
    const ids = section.slots.map((sl) => sl.articleId);
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    patchSection(selected, { slots: section.slots.map((sl, k) => ({ ...sl, articleId: ids[k]! })) });
  };

  const slotWarning = (articleId: string | null): string | null => {
    if (!articleId) return 'Empty slot';
    const a = articles[articleId];
    if (!a) return 'Story no longer exists';
    const v = a.versions[lang];
    if (!v) return `No ${LANG_LABEL[lang]} version — slot will be skipped`;
    if (v.status !== 'published') return `${LANG_LABEL[lang]} version is not published`;
    return null;
  };

  const warnings = useMemo(() => {
    let count = 0;
    for (const id of config.desktopOrder) {
      const sec = config.sections[id]!;
      if (!sec.enabled[lang]) continue;
      for (const sl of sec.slots) if (slotWarning(sl.articleId)) count += 1;
    }
    return count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, lang, articles]);

  const save = async (publish: boolean) => {
    setBusy(publish ? 'publish' : 'save');
    try {
      const result = await adminService.saveHomepage(config, publish);
      setSaved(result);
      setConfig(result);
      toast(publish ? 'Homepage layout published.' : 'Homepage draft saved.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Saving failed.', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Site"
        title="Homepage Manager"
        description="Arrange sections and story placements for each edition. The public homepage design does not change — only what appears in it."
        actions={
          <>
            {dirty && <Button variant="ghost" icon={<Undo2 size={15} aria-hidden />} onClick={() => setConfirmDiscard(true)}>Discard</Button>}
            <Button icon={<Eye size={15} aria-hidden />} onClick={() => setPreview(true)}>Preview</Button>
            <Button icon={<Save size={15} aria-hidden />} onClick={() => save(false)} busy={busy === 'save'} disabled={!dirty || busy !== null}>Save draft</Button>
            <Button variant="success" icon={<Send size={15} aria-hidden />} onClick={() => setConfirmPublish(true)} disabled={(!dirty && !unpublished) || busy !== null} busy={busy === 'publish'}>Publish layout</Button>
          </>
        }
      />
      <div className={s.stack}>
        <div className={hp.controls}>
          <Tabs idPrefix="hp-lang" label="Edition" value={lang} onChange={setLang} items={LANGS.map((l) => ({ id: l, label: `${LANG_LABEL[l]} edition` }))} />
          <div className={s.inlineActions}>
            <Button size="sm" variant={device === 'desktop' ? 'primary' : 'secondary'} icon={<Monitor size={14} aria-hidden />} aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>Desktop order</Button>
            <Button size="sm" variant={device === 'mobile' ? 'primary' : 'secondary'} icon={<Smartphone size={14} aria-hidden />} aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>Mobile order</Button>
          </div>
          <span className={s.small + ' ' + s.muted}>
            {dirty ? <Badge tone="amber" plain>Unsaved changes</Badge> : unpublished ? <Badge tone="blue" plain>Saved draft not yet published</Badge> : `Published ${formatDateTime(saved.publishedAt)}`}
          </span>
        </div>
        {warnings > 0 && <Notice tone="warning">{warnings} placement{warnings > 1 ? 's' : ''} in the {LANG_LABEL[lang]} edition {warnings > 1 ? 'need' : 'needs'} attention (missing or unpublished {LANG_LABEL[lang]} versions).</Notice>}

        <div className={hp.layout}>
          <Card title={`Sections · ${device === 'desktop' ? 'Desktop' : 'Mobile'} order`} subtitle="Drag, or use the arrows, to reorder. Toggles apply to the selected edition." flush id="hp-sections">
            <ol className={hp.sections}>
              {order.map((id, index) => {
                const sec = config.sections[id]!;
                const on = sec.enabled[lang] && sec.devices[device];
                return (
                  <li
                    key={id}
                    className={`${hp.section} ${selected === id ? hp.sectionSelected : ''} ${!on ? hp.sectionOff : ''} ${dragId === id ? hp.dragging : ''}`}
                    draggable
                    onDragStart={(e) => { setDragId(id); e.dataTransfer.effectAllowed = 'move'; }}
                    onDragOver={(e) => { e.preventDefault(); if (dragId && dragId !== id) move(dragId, index); }}
                    onDragEnd={() => setDragId(null)}
                    data-testid="hp-section"
                  >
                    <GripVertical size={16} className={hp.grip} aria-hidden />
                    <span className={hp.pos}>{index + 1}</span>
                    <button type="button" className={hp.sectionName} onClick={() => setSelected(id)} aria-pressed={selected === id}>
                      <strong>{sec.name}</strong>
                      <span>{sec.kind === 'stories' ? `${sec.slots.length} placement${sec.slots.length === 1 ? '' : 's'}` : 'Module'}{!sec.devices[device] ? ` · hidden on ${device}` : ''}</span>
                    </button>
                    <div className={hp.sectionTools}>
                      <Switch checked={sec.enabled[lang]} onChange={(v) => patchSection(id, { enabled: { ...sec.enabled, [lang]: v } })} label={<span className="sr-only">Show {sec.name} in {LANG_LABEL[lang]} edition</span>} />
                      <Button size="sm" variant="ghost" iconOnly icon={<ArrowUp size={14} aria-hidden />} disabled={index === 0} onClick={() => move(id, index - 1)}>{`Move ${sec.name} up`}</Button>
                      <Button size="sm" variant="ghost" iconOnly icon={<ArrowDown size={14} aria-hidden />} disabled={index === order.length - 1} onClick={() => move(id, index + 1)}>{`Move ${sec.name} down`}</Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>

          <Card
            title={section.name}
            subtitle={section.description}
            id="hp-placements"
            actions={
              <div className={s.inlineActions}>
                <Switch checked={section.devices.desktop} onChange={(v) => patchSection(selected, { devices: { ...section.devices, desktop: v } })} label="Desktop" />
                <Switch checked={section.devices.mobile} onChange={(v) => patchSection(selected, { devices: { ...section.devices, mobile: v } })} label="Mobile" />
              </div>
            }
          >
            {!section.enabled[lang] && <div style={{ marginBottom: 12 }}><Notice tone="info">This section is hidden in the {LANG_LABEL[lang]} edition.</Notice></div>}
            {section.slots.length === 0 ? (
              <EmptyState title="No story placements" text="This module’s content is managed elsewhere (advertisements, regional search or galleries). You can still show, hide or reorder it." />
            ) : (
              <ol className={hp.slots}>
                {section.slots.map((sl, i) => {
                  const a = sl.articleId ? articles[sl.articleId] : undefined;
                  const warning = slotWarning(sl.articleId);
                  return (
                    <li key={sl.id} className={`${hp.slot} ${sl.role === 'lead' ? hp.slotLead : ''}`} data-testid="hp-slot">
                      <div className={hp.slotHead}>
                        <span className={hp.slotLabel}>{sl.label}</span>
                        {sl.role === 'lead' && <Badge tone="red" plain>Lead</Badge>}
                        {sl.role === 'secondary' && <Badge tone="blue" plain>Secondary</Badge>}
                      </div>
                      <div className={hp.slotBody}>
                        {a?.image?.src ? <img src={a.image.src} alt="" className={s.thumb} /> : <span className={s.thumbEmpty} />}
                        <div className={s.listMain}>
                          <p className={s.listTitle} lang={lang}>{a ? headlineOf(a, lang) : 'Empty'}</p>
                          {warning && <p className={hp.slotWarn}>{warning}</p>}
                        </div>
                        <div className={hp.slotActions}>
                          <Button size="sm" variant="ghost" iconOnly icon={<ArrowUp size={14} aria-hidden />} disabled={i === 0} onClick={() => swapSlots(i, i - 1)}>Move story up</Button>
                          <Button size="sm" variant="ghost" iconOnly icon={<ArrowDown size={14} aria-hidden />} disabled={i === section.slots.length - 1} onClick={() => swapSlots(i, i + 1)}>Move story down</Button>
                          <Button size="sm" icon={<RefreshCw size={14} aria-hidden />} onClick={() => setPicking(sl.id)}>Change</Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      </div>

      <StoryPicker
        open={picking !== null}
        lang={lang}
        currentId={section.slots.find((sl) => sl.id === picking)?.articleId}
        onClose={() => setPicking(null)}
        onPick={(a) => { setArticles((m) => ({ ...m, [a.id]: a })); setSlot(picking!, a.id); setPicking(null); }}
      />

      <Modal open={preview} onClose={() => setPreview(false)} title={`Layout preview · ${LANG_LABEL[lang]} · ${device === 'desktop' ? 'Desktop' : 'Mobile'}`} wide>
        <p className={s.small + ' ' + s.muted} style={{ marginTop: 0 }}>Schematic of section order and placements. Visual styling is unchanged on the public site.</p>
        <div className={`${hp.preview} ${device === 'mobile' ? hp.previewMobile : ''}`} lang={lang}>
          {order.filter((id) => config.sections[id]!.enabled[lang] && config.sections[id]!.devices[device]).map((id) => {
            const sec = config.sections[id]!;
            const stories = sec.slots.filter((sl) => sl.articleId && articles[sl.articleId]?.versions[lang]);
            return (
              <section key={id} className={hp.previewSection}>
                <h3>{sec.name}</h3>
                {sec.kind === 'module' ? <div className={hp.previewModule}>{sec.description}</div> : (
                  <ul>
                    {stories.slice(0, device === 'mobile' ? 3 : 6).map((sl) => <li key={sl.id} className={sl.role === 'lead' ? hp.previewLead : ''}>{headlineOf(articles[sl.articleId!]!, lang)}</li>)}
                    {stories.length > (device === 'mobile' ? 3 : 6) && <li className={hp.previewMore}>+{stories.length - (device === 'mobile' ? 3 : 6)} more</li>}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmPublish}
        title="Publish homepage layout?"
        tone="success"
        confirmLabel="Publish layout"
        message="Both editions will use this section order, visibility and story placement immediately. Articles themselves are not published by this action."
        onCancel={() => setConfirmPublish(false)}
        onConfirm={() => { setConfirmPublish(false); void save(true); }}
      />
      <ConfirmDialog
        open={confirmDiscard}
        title="Discard layout changes?"
        message="All changes since the last save will be lost."
        confirmLabel="Discard changes"
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => { setConfig(saved); setConfirmDiscard(false); }}
      />
    </>
  );
}
