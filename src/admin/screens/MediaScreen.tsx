'use client';

import { Film, GalleryHorizontalEnd, Image as ImageIcon, Search, Trash2, Upload } from 'lucide-react';
import { staffImageSrc } from '../data/service';
import { useRef, useState, type DragEvent } from 'react';
import { FramingTool } from '../components/media/FramingTool';
import { useAdmin, useUnsavedChanges } from '../components/shell/AdminContext';
import { AdminLink } from '../components/shell/AdminLink';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, LoadingRows, Modal, Notice, PageHeader, Tabs, TextArea, TextInput, ui, useToast } from '../components/ui';
import { adminService, mediaUsage } from '../data/service';
import { useAsync, useDebounced } from '../hooks/useAsync';
import type { MediaAsset, MediaKind } from '../types';
import { formatDateTime } from '../utils';
import md from './media.module.css';
import s from './screens.module.css';

const KIND_ICON = { image: ImageIcon, video: Film, gallery: GalleryHorizontalEnd };

function size(kb: number) {
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

export function MediaScreen() {
  const toast = useToast();
  const { can } = useAdmin();
  const [kind, setKind] = useState<MediaKind | 'all'>('all');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const q = useDebounced(search);
  const media = useAsync(() => adminService.listMedia({ kind, search: q }), [kind, q]);

  const upload = async (files: FileList | File[]) => {
    const list = [...files];
    if (!list.length) return;
    setUploading(list.map((f) => f.name));
    let ok = 0;
    for (const file of list) {
      try {
        await adminService.uploadMedia(file);
        ok += 1;
      } catch (err) {
        toast(`${file.name}: ${err instanceof Error ? err.message : 'upload failed'}`, 'error');
      }
    }
    setUploading([]);
    if (ok) {
      toast(`${ok} file${ok > 1 ? 's' : ''} uploaded. Add alt text and credits before use.`);
      media.reload();
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    void upload(e.dataTransfer.files);
  };

  return (
    <>
      <PageHeader
        eyebrow="Site"
        title="Media Library"
        description="Photos, video assets and galleries used across both editions."
        actions={<Button variant="primary" icon={<Upload size={15} aria-hidden />} onClick={() => input.current?.click()} busy={uploading.length > 0}>Upload</Button>}
      />
      <input ref={input} type="file" accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm" multiple hidden onChange={(e) => { void upload(e.target.files ?? []); e.target.value = ''; }} data-testid="media-upload-input" />
      <div className={s.stack}>
        <div
          className={`${md.drop} ${dragOver ? md.dropActive : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <Upload size={18} aria-hidden />
          {uploading.length ? <span role="status">Uploading {uploading.join(', ')}…</span> : <span>Drag images or videos here, or <button type="button" onClick={() => input.current?.click()}>browse files</button>. Images: JPEG, PNG, GIF or WebP up to 10 MB. Videos: MP4 or WebM up to 4 MB.</span>}
        </div>
        {can('media.manage') && <UsagePanel />}
        <Card flush>
          <div style={{ padding: '0 12px' }}>
            <Tabs idPrefix="media" label="Media type" value={kind} onChange={setKind} items={[
              { id: 'all', label: 'All media' }, { id: 'image', label: 'Images' }, { id: 'video', label: 'Videos' }, { id: 'gallery', label: 'Galleries' },
            ]} />
          </div>
          <div className={ui.toolbar} role="search">
            <div className={ui.searchBox}>
              <Search size={15} aria-hidden />
              <TextInput type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search file names, alt text, captions or credits" aria-label="Search media" />
            </div>
            {media.data && <span className={s.small + ' ' + s.muted}>{media.data.length} item{media.data.length === 1 ? '' : 's'}</span>}
          </div>
          <div id="media-panel" role="tabpanel" aria-labelledby={`media-tab-${kind}`}>
            {media.error ? <ErrorState error={media.error} onRetry={media.reload} title="Media could not load" /> : media.loading ? <LoadingRows rows={4} label="Loading media" /> : !media.data?.length ? (
              <EmptyState title={search ? 'No media matches your search' : 'No media yet'} text={search ? 'Try another term.' : 'Upload images or videos to get started.'} />
            ) : (
              <ul className={md.grid}>
                {media.data.map((m) => {
                  const Icon = KIND_ICON[m.kind];
                  return (
                    <li key={m.id}>
                      <button type="button" className={md.item} onClick={() => setSelected(m)} data-testid="media-item">
                        <span className={md.thumbWrap}>
                          <img src={staffImageSrc(m.thumb)} alt="" loading="lazy" />
                          <span className={md.kind}><Icon size={12} aria-hidden /> {m.kind === 'gallery' ? `${m.photoCount} photos` : m.kind === 'video' ? m.duration : m.format}</span>
                        </span>
                        <span className={md.title}>{m.title}</span>
                        <span className={md.meta}>
                          {m.usedIn.length ? `Used in ${m.usedIn.length}` : 'Unused'}
                          {m.kind === 'image' && !m.alt && <Badge tone="amber" plain>No alt</Badge>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>
      {selected && <MediaDetails key={selected.id} asset={selected} onClose={() => setSelected(null)} onChanged={() => { setSelected(null); media.reload(); }} />}
    </>
  );
}

function MediaDetails({ asset, onClose, onChanged }: { asset: MediaAsset; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState(asset);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [altError, setAltError] = useState<string | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(asset);
  useUnsavedChanges('media-details', dirty);

  const save = async () => {
    if (draft.kind === 'image' && !draft.alt.trim()) { setAltError('Alt text is required for images.'); return; }
    setBusy(true);
    try {
      await adminService.updateMedia(draft);
      toast('Media details saved.');
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await adminService.deleteMedia(asset.id);
      toast(`Deleted ${asset.title}.`);
      onChanged();
    } catch (err) {
      setConfirmDelete(false);
      toast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const close = () => (dirty ? setConfirmClose(true) : onClose());

  return (
    <>
      <Modal open title={asset.title} onClose={close} wide footer={
        <>
          <Button variant="ghost" icon={<Trash2 size={15} aria-hidden />} onClick={() => setConfirmDelete(true)} disabled={busy} style={{ marginRight: 'auto' }}>Delete</Button>
          <Button onClick={close} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={save} busy={busy} disabled={!dirty}>Save details</Button>
        </>
      }>
        <div className={md.details}>
          <div>
            {asset.kind === 'video' && asset.src.startsWith('blob:') ? <video src={asset.src} controls className={md.preview} /> : asset.kind === 'image' ? (
              <FramingTool
                src={asset.src}
                alt={draft.alt}
                focal={draft.focal}
                crop={draft.crop}
                canCrop={asset.src.startsWith('/img/')}
                onChange={({ focal, crop }) => setDraft((d) => {
                  const next = { ...d, focal, crop };
                  if (!focal) delete next.focal;
                  if (!crop) delete next.crop;
                  return next;
                })}
              />
            ) : <img src={staffImageSrc(asset.src)} alt={draft.alt} className={md.preview} />}
            <dl className={md.info}>
              <dt>Type</dt><dd>{asset.kind}{asset.photoCount ? ` · ${asset.photoCount} photos` : ''}</dd>
              <dt>Format</dt><dd>{asset.format}</dd>
              {asset.width > 0 && <><dt>Dimensions</dt><dd>{asset.width} × {asset.height}</dd></>}
              {asset.duration && <><dt>Duration</dt><dd>{asset.duration}</dd></>}
              <dt>File size</dt><dd>{size(asset.sizeKb)}</dd>
              <dt>Uploaded</dt><dd>{formatDateTime(asset.uploadedAt)}</dd>
            </dl>
          </div>
          <div className={s.stack} style={{ gap: 14 }}>
            <Field label="Title">{(p) => <TextInput {...p} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />}</Field>
            <Field label="Alt text" required={draft.kind === 'image'} error={altError} hint="Describe what the image shows for screen-reader users.">
              {(p) => <TextArea {...p} rows={2} value={draft.alt} onChange={(e) => { setDraft({ ...draft, alt: e.target.value }); setAltError(null); }} />}
            </Field>
            <Field label="Alt text (Bangla)" hint="Shown on the Bangla site. Leave empty to use the English alt text.">
              {(p) => <TextArea {...p} lang="bn" rows={2} value={draft.altBn ?? ''} onChange={(e) => setDraft({ ...draft, altBn: e.target.value })} />}
            </Field>
            <Field label="Caption">{(p) => <TextArea {...p} rows={2} value={draft.caption} onChange={(e) => setDraft({ ...draft, caption: e.target.value })} />}</Field>
            <Field label="Caption (Bangla)">{(p) => <TextArea {...p} lang="bn" rows={2} value={draft.captionBn ?? ''} onChange={(e) => setDraft({ ...draft, captionBn: e.target.value })} />}</Field>
            <Field label="Credit">{(p) => <TextInput {...p} value={draft.credit} placeholder="Photographer / agency" onChange={(e) => setDraft({ ...draft, credit: e.target.value })} />}</Field>
            <div>
              <p className={ui.label} style={{ margin: '0 0 6px' }}>Usage</p>
              {asset.usedIn.length === 0 ? <p className={s.small + ' ' + s.muted} style={{ margin: 0 }}>Not used anywhere yet.</p> : (
                <ul className={md.usage}>
                  {asset.usedIn.map((u) => <li key={u}>{/^[a-z]+\d+$/i.test(u) ? <AdminLink to={`/articles/${u}`}>Article {u}</AdminLink> : u}</li>)}
                </ul>
              )}
            </div>
            {asset.usedIn.length > 0 && <Notice tone="info">Caption and credit edits here do not change captions already set on articles. Crop and focal point changes apply everywhere within a few minutes.</Notice>}
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={confirmDelete} title="Delete this file?" message={asset.usedIn.length ? `“${asset.title}” is used in ${asset.usedIn.length} place(s). It cannot be deleted until it is replaced there.` : `“${asset.title}” will be permanently removed from the library.`} confirmLabel="Delete file" busy={busy} onCancel={() => setConfirmDelete(false)} onConfirm={remove} />
      <ConfirmDialog open={confirmClose} title="Discard changes?" message="Your edits to this file’s details have not been saved." confirmLabel="Discard" onCancel={() => setConfirmClose(false)} onConfirm={() => { setConfirmClose(false); onClose(); }} />
    </>
  );
}

const bytes = (n: number | null) => (n === null ? '—' : n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(2)} GB` : `${(n / 1024 ** 2).toFixed(1)} MB`);

/** Cloudinary free-tier usage (credits cover storage, bandwidth and transformations together). */
function UsagePanel() {
  const usage = useAsync(() => mediaUsage(), []);
  if (usage.loading || usage.error || !usage.data) return null;
  const u = usage.data;
  const percent = u.usedPercent ?? (u.creditsUsed !== null && u.creditsLimit ? (u.creditsUsed / u.creditsLimit) * 100 : null);
  const tone = percent === null ? '' : percent >= 90 ? md.meterDanger : percent >= 70 ? md.meterWarn : '';
  return (
    <Card title="Cloudinary usage" subtitle={`Free plan${u.plan ? ` (${u.plan})` : ''} · this month${u.updatedAt ? ` · updated ${u.updatedAt}` : ''}`} id="media-usage">
      <div className={md.usagePanel} data-testid="media-usage">
        {percent !== null && (
          <div className={md.meterRow}>
            <span>Credits: {u.creditsUsed?.toFixed(2)} of {u.creditsLimit}</span>
            <span className={`${md.meter} ${tone}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-label="Credits used">
              <span style={{ width: `${Math.min(100, percent)}%` }} />
            </span>
            <strong>{percent.toFixed(1)}%</strong>
          </div>
        )}
        <dl className={md.info}>
          <dt>Storage</dt><dd>{bytes(u.storageBytes)}</dd>
          <dt>Bandwidth</dt><dd>{bytes(u.bandwidthBytes)}</dd>
          <dt>Transformations</dt><dd>{u.transformations ?? '—'}</dd>
          {u.resources !== null && <><dt>Stored files</dt><dd>{u.resources}</dd></>}
        </dl>
        {percent !== null && percent >= 70 && <Notice tone="warning">The free plan is {percent >= 90 ? 'almost' : 'more than two-thirds'} used this month. Delete unused images; the site never upgrades the plan by itself.</Notice>}
      </div>
    </Card>
  );
}
