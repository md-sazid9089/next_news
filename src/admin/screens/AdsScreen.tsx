'use client';
import { VideoAd } from '@/components/common/VideoAd';
import { isVideo, validDestination, videoSource, youtubeId } from '@/lib/videoAds';
import { Pause, Pencil, Play, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, CampaignBadge, Checkbox, ConfirmDialog, EmptyState, ErrorState, Field, LoadingRows, Modal, PageHeader, Select, Stat, Switch, Tabs, TextInput, ui, useToast } from '../components/ui';
import { adminService, desk, staffImageSrc } from '../data/service';
import { IMAGE_MIME } from '@/lib/imageSignature';
import { useAsync } from '../hooks/useAsync';
import type { AdPlacement, Campaign, CampaignStatus } from '../types';
import { campaignStatus, formatDate, formatNumber, fromDhakaInput, toDhakaInput } from '../utils';
import { Enquiries, PlacementGuide } from './AdEnquiries';
import { PLACEMENT_NAMES, isPlacement, type AdEnquiry } from '@/lib/adPlacements';
import s from './screens.module.css';

/** An enquiry turned into a campaign: filled in as far as it goes, and paused until someone switches it on. */
const fromEnquiry = (e: AdEnquiry): Campaign => ({
  ...blankCampaign(isPlacement(e.placement) ? PLACEMENT_NAMES[e.placement].id : 'home-campaign', ''), name: `${e.name}: campaign`.slice(0, 200), advertiser: e.name, paused: true,
});

const blankCampaign = (placementId: string, creativeSrc: string): Campaign => ({
  id: '', name: '', advertiser: '', placementId, creativeSrc, href: 'https://', startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(), sponsored: false, paused: false, impressions: 0, clicks: 0,
});

export function AdsScreen() {
  const toast = useToast();
  const [tab, setTab] = useState<'campaigns' | 'enquiries' | 'placements'>('campaigns');
  const [status, setStatus] = useState<CampaignStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [enquiry, setEnquiry] = useState<AdEnquiry | null>(null);
  const [enquiriesKey, setEnquiriesKey] = useState(0);
  const [deleting, setDeleting] = useState<Campaign | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const data = useAsync(async () => {
    const [placements, campaigns] = await Promise.all([adminService.listPlacements(), adminService.listCampaigns()]);
    return { placements, campaigns };
  }, []);

  const placementName = (id: string) => data.data?.placements.find((p) => p.id === id)?.name ?? id;
  const creatives = useMemo(() => [...new Set((data.data?.campaigns ?? []).map((c) => c.creativeSrc).filter(Boolean))], [data.data]);
  const rows = useMemo(() => (data.data?.campaigns ?? []).filter((c) => (status === 'all' || campaignStatus(c) === status) && (!search || `${c.name} ${c.advertiser}`.toLowerCase().includes(search.toLowerCase()))), [data.data, status, search]);
  const counts = useMemo(() => {
    const out: Record<CampaignStatus, number> = { active: 0, scheduled: 0, expired: 0, paused: 0 };
    for (const c of data.data?.campaigns ?? []) out[campaignStatus(c)] += 1;
    return out;
  }, [data.data]);

  const closeForm = () => { setEditing(null); setEnquiry(null); };
  const saved = async (id: string) => {
    if (enquiry) {
      try {
        await desk('updateAdEnquiry', enquiry.id, { campaignId: id });
        setEnquiriesKey((k) => k + 1);
      } catch {
        toast('The campaign is saved, but it could not be linked to the enquiry.', 'error');
      }
    }
    closeForm();
    data.reload();
  };
  const openCampaign = (e: AdEnquiry) => {
    const existing = data.data?.campaigns.find((c) => c.id === e.campaign_id);
    setEnquiry(existing ? null : e);
    setEditing(existing ?? fromEnquiry(e));
  };

  const togglePause = async (c: Campaign) => {
    setBusy(c.id);
    try {
      await adminService.saveCampaign({ ...c, paused: !c.paused });
      toast(c.paused ? `${c.name} resumed.` : `${c.name} paused.`);
      data.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('delete');
    try {
      await adminService.deleteCampaign(deleting!.id);
      toast(`${deleting!.name} deleted.`);
      data.reload();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(null);
      setDeleting(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Site"
        title="Advertisements"
        description="Enquiries, ad placements, campaign schedules and sponsored-content labelling."
        actions={<Button variant="primary" icon={<Plus size={15} aria-hidden />} disabled={!data.data?.placements.length} onClick={() => setEditing(blankCampaign(data.data!.placements[0]!.id, creatives[0] ?? ''))}>New campaign</Button>}
      />
      <div className={s.stack}>
        <div className={s.statGrid} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
          <Stat label="Active" value={data.data ? counts.active : '—'} />
          <Stat label="Scheduled" value={data.data ? counts.scheduled : '—'} />
          <Stat label="Paused" value={data.data ? counts.paused : '—'} />
          <Stat label="Expired" value={data.data ? counts.expired : '—'} />
          <Stat label="Placements" value={data.data ? data.data.placements.length : '—'} />
        </div>
        <Card flush>
          <div style={{ padding: '0 12px' }}>
            <Tabs idPrefix="ads" label="Advertising" value={tab} onChange={setTab} items={[{ id: 'campaigns', label: 'Campaigns' }, { id: 'enquiries', label: 'Enquiries' }, { id: 'placements', label: 'Placements' }]} />
          </div>
          <div id="ads-panel" role="tabpanel" aria-labelledby={`ads-tab-${tab}`}>
            {data.error ? <ErrorState error={data.error} onRetry={data.reload} /> : data.loading || !data.data ? <LoadingRows rows={5} /> : tab === 'campaigns' ? (
              <>
                <div className={ui.toolbar} role="search">
                  <div className={ui.searchBox}>
                    <Search size={15} aria-hidden />
                    <TextInput type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search campaigns or advertisers" aria-label="Search campaigns" />
                  </div>
                  <Select className={ui.filter} value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter by status">
                    <option value="all">All statuses</option><option value="active">Active</option><option value="scheduled">Scheduled</option><option value="paused">Paused</option><option value="expired">Expired</option>
                  </Select>
                </div>
                {rows.length === 0 ? <EmptyState title="No campaigns match" text="Change the filter or create a campaign." /> : (
                  <div className={ui.tableWrap}>
                    <table className={`${ui.table} ${ui.stackTable}`}>
                      <thead><tr><th scope="col">Campaign</th><th scope="col">Placement</th><th scope="col">Schedule</th><th scope="col">Status</th><th scope="col">Performance</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                      <tbody>
                        {rows.map((c) => (
                          <tr key={c.id} data-testid="campaign-row">
                            <td data-label="Campaign">
                              <div className={s.articleCell}>
                                {c.creativeSrc ? <img src={staffImageSrc(c.creativeSrc)} alt="" className={s.thumb} style={{ objectFit: 'contain', background: '#f3f4f6' }} /> : <span className={s.thumbEmpty} />}
                                <div><span className={s.headline}>{c.name}</span><div className={s.sub}>{c.advertiser}</div>{c.sponsored && <div className={s.chips}><Badge tone="violet" plain>Sponsored content</Badge></div>}</div>
                              </div>
                            </td>
                            <td data-label="Placement">{placementName(c.placementId)}</td>
                            <td data-label="Schedule" className={s.nowrap}>{formatDate(c.startsAt)} – {formatDate(c.endsAt)}</td>
                            <td data-label="Status"><CampaignBadge status={campaignStatus(c)} /></td>
                            <td data-label="Performance" className={s.nowrap}>{formatNumber(c.impressions)} imp · {c.impressions ? ((c.clicks / c.impressions) * 100).toFixed(2) : '0.00'}% CTR
                              {isVideo(c.placementId) && <div className={s.sub}>{c.clicks} CTA clicks · {c.plays ?? 0} plays · {c.pauses ?? 0} pauses<br />{c.completions ?? 0} completions · {c.videoErrors ?? 0} errors</div>}
                            </td>
                            <td>
                              <div className={ui.rowActions}>
                                {campaignStatus(c) !== 'expired' && <Button size="sm" variant="ghost" iconOnly icon={c.paused ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />} busy={busy === c.id} onClick={() => togglePause(c)}>{c.paused ? `Resume ${c.name}` : `Pause ${c.name}`}</Button>}
                                <Button size="sm" variant="ghost" iconOnly icon={<Pencil size={15} aria-hidden />} onClick={() => setEditing(c)}>{`Edit ${c.name}`}</Button>
                                <Button size="sm" variant="ghost" iconOnly icon={<Trash2 size={15} aria-hidden />} onClick={() => setDeleting(c)}>{`Delete ${c.name}`}</Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : tab === 'enquiries' ? (
              <Enquiries key={enquiriesKey} campaigns={data.data.campaigns} onCampaign={openCampaign} />
            ) : (
              <><PlacementGuide /><Placements placements={data.data.placements} campaigns={data.data.campaigns} /></>
            )}
          </div>
        </Card>
      </div>
      {editing && data.data && <CampaignForm key={editing.id || 'new'} initial={editing} placements={data.data.placements} creatives={creatives} enquiry={enquiry} onClose={closeForm} onSaved={saved} />}
      <ConfirmDialog open={deleting !== null} title={`Delete ${deleting?.name ?? ''}?`} message="The campaign and its delivery schedule will be removed. Reporting history is kept by the ad server." confirmLabel="Delete campaign" busy={busy === 'delete'} onCancel={() => setDeleting(null)} onConfirm={remove} />
    </>
  );
}

function Placements({ placements, campaigns }: { placements: AdPlacement[]; campaigns: Campaign[] }) {
  if (!placements.length) return <EmptyState title="No placements configured" />;
  return (
    <div className={ui.tableWrap}>
      <table className={`${ui.table} ${ui.stackTable}`}>
        <thead><tr><th scope="col">Placement</th><th scope="col">Location</th><th scope="col">Size</th><th scope="col">Device</th><th scope="col">Serving now</th></tr></thead>
        <tbody>
          {placements.map((p) => {
            const live = campaigns.filter((c) => c.placementId === p.id && campaignStatus(c) === 'active');
            return (
              <tr key={p.id}>
                <td data-label="Placement"><strong>{p.name}</strong><div className={s.sub}><code>{p.id}</code></div></td>
                <td data-label="Location">{p.location}</td>
                <td data-label="Size" className={s.nowrap}>{p.size}</td>
                <td data-label="Device">{p.device === 'all' ? 'All devices' : p.device === 'desktop' ? 'Desktop' : 'Mobile'}</td>
                <td data-label="Serving now">{live.length ? live.map((c) => c.name).join(', ') : <Badge tone="amber" plain>House ad / empty</Badge>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CampaignForm({ initial, placements, creatives, enquiry, onClose, onSaved }: { initial: Campaign; placements: AdPlacement[]; creatives: string[]; enquiry: AdEnquiry | null; onClose: () => void; onSaved: (id: string) => void }) {
  const toast = useToast();
  const [c, setC] = useState(initial);
  const video = isVideo(c.placementId);
  const source = videoSource(c);
  const [bangla, setBangla] = useState(false);
  const [start, setStart] = useState(toDhakaInput(initial.startsAt));
  const [end, setEnd] = useState(toDhakaInput(initial.endsAt));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [uploading, setUploading] = useState(false);
  // Fixed for the life of the form, so retrying a save after a lost response updates the same campaign.
  const [newId] = useState(() => `cmp-${crypto.randomUUID()}`);
  const [options, setOptions] = useState(creatives);
  const fileInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const upload = async (file: File | undefined, phone = false) => {
    if (!file) return;
    setUploading(true);
    try {
      const asset = await adminService.uploadMedia(file);
      setOptions((o) => [asset.src, ...o.filter((x) => x !== asset.src)]);
      setC((prev) => ({ ...prev, [phone ? 'creativeSrcMobile' : 'creativeSrc']: asset.src }));
      toast(`${file.name} uploaded.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
      if (phoneInput.current) phoneInput.current.value = '';
    }
  };
  const dirty = JSON.stringify(c) !== JSON.stringify(initial) || start !== toDhakaInput(initial.startsAt) || end !== toDhakaInput(initial.endsAt);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!c.name.trim()) e.name = 'Campaign name is required.';
    if (!c.advertiser.trim()) e.advertiser = 'Advertiser is required.';
    if (!/^https:\/\/[^\s]+\.[^\s]+/.test(c.href)) e.href = 'Use a full https:// URL.';
    if (!video && !c.creativeSrc) e.creative = 'Choose or upload an image.';
    if (video && !source) e.videoUrl = 'Enter a direct https:// link ending in .mp4, or a YouTube watch, share, embed, live or Shorts link.';
    if (video && source?.kind === 'mp4' && !c.creativeSrc) e.creative = 'Choose or upload an image to show when the video cannot play.';
    if (video && !validDestination(c.href)) e.href = 'Use a full https:// URL.';
    const startsAt = fromDhakaInput(start);
    const endsAt = fromDhakaInput(end);
    if (!startsAt) e.start = 'Start date is required.';
    if (!endsAt) e.end = 'End date is required.';
    else if (startsAt && new Date(endsAt) <= new Date(startsAt)) e.end = 'End must be after the start.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await adminService.saveCampaign({ ...c, id: c.id || newId, startsAt: startsAt!, endsAt: endsAt! });
      toast(`${c.name} saved.`);
      onSaved(c.id || newId);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const creative = (
    <>
      <Field label={video ? 'Fallback image' : 'Creative'} required={video && source?.kind === 'mp4'} error={errors.creative} hint={video ? 'Shown while the video loads and whenever it cannot play. 16:9 fits best.' : 'JPEG, PNG, GIF, WebP or AVIF. Animated GIF and WebP keep playing on the site.'}>{(p) => <Select {...p} value={c.creativeSrc} onChange={(e) => setC({ ...c, creativeSrc: e.target.value })}>{video && <option value="">None</option>}{options.map((src) => <option key={src} value={src}>{src.startsWith('/img/') ? `Uploaded ${src.split('/')[2]!.slice(3, 11)}` : src.split('/').pop()}</option>)}</Select>}</Field>
      <div style={{ alignSelf: 'end' }}>
        <input ref={fileInput} type="file" accept={IMAGE_MIME.join(',')} hidden onChange={(e) => upload(e.target.files?.[0])} data-testid="creative-upload" />
        <Button icon={<Upload size={15} aria-hidden />} busy={uploading} onClick={() => fileInput.current?.click()}>Upload creative</Button>
      </div>
    </>
  );

  const close = () => (dirty ? setConfirmClose(true) : onClose());
  return (
    <>
      <Modal open title={initial.id ? `Edit ${initial.name}` : enquiry ? `Prepare campaign for ${enquiry.name}` : 'New campaign'} onClose={close} wide footer={<><Button onClick={close} disabled={busy}>Cancel</Button><Button variant="primary" onClick={submit} busy={busy} disabled={(!dirty && !enquiry) || uploading}>Save campaign</Button></>}>
        {enquiry && <p className={s.sub} style={{ marginBottom: 14 }}>Requested dates: {enquiry.preferred_dates || 'flexible'}. The campaign is saved as paused. Confirm the price, dates and artwork, then switch it on yourself.</p>}
        <div className={ui.formGrid}>
          <Field label="Campaign name" required error={errors.name}>{(p) => <TextInput {...p} value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} data-autofocus />}</Field>
          <Field label="Advertiser" required error={errors.advertiser}>{(p) => <TextInput {...p} value={c.advertiser} onChange={(e) => setC({ ...c, advertiser: e.target.value })} />}</Field>
          <Field label="Placement" required>{(p) => <Select {...p} disabled={uploading} value={c.placementId} onChange={(e) => setC({ ...c, placementId: e.target.value, creativeSrc: isVideo(e.target.value) ? (video ? c.creativeSrc : '') : c.creativeSrc || options[0] || '' })}>{placements.map((pl) => <option key={pl.id} value={pl.id}>{pl.name} · {pl.size}</option>)}</Select>}</Field>
          {video ? <>
            <Field label="Advertiser (Bangla)" hint="Optional. Defaults to the advertiser above.">{(p) => <TextInput {...p} maxLength={200} value={c.advertiserBn ?? ''} onChange={(e) => setC({ ...c, advertiserBn: e.target.value })} />}</Field>
            <Field label="Video URL" className={ui.full} required error={errors.videoUrl} hint="A direct link to an .mp4 file plays as a silent looping banner. A YouTube link plays in YouTube’s own player. Confirm playback in the preview before activation.">{(p) => <TextInput {...p} type="url" maxLength={500} value={c.videoUrl || c.youtubeUrl || ''} onChange={(e) => {
              const url = e.target.value.trim();
              setC({ ...c, ...(youtubeId(url) ? { youtubeUrl: url, videoUrl: undefined } : { youtubeUrl: undefined, videoUrl: url }) });
            }} />}</Field>
            {creative}
            <Field label="CTA (English)">{(p) => <TextInput {...p} maxLength={48} placeholder="Learn more" value={c.cta ?? ''} onChange={(e) => setC({ ...c, cta: e.target.value })} />}</Field>
            <Field label="CTA (Bangla)">{(p) => <TextInput {...p} maxLength={48} placeholder="আরও জানুন" value={c.ctaBn ?? ''} onChange={(e) => setC({ ...c, ctaBn: e.target.value })} />}</Field>
            {source && <div className={ui.full} style={{ maxWidth: c.placementId === 'spotlight-video' ? 360 : undefined }}>
              <Switch label="Preview in Bangla" checked={bangla} onChange={setBangla} />
              <VideoAd source={source} fallback={staffImageSrc(c.creativeSrc)} advertiser={(bangla && c.advertiserBn) || c.advertiser} locale={bangla ? 'bn' : 'en'}
                cta={(bangla ? c.ctaBn : c.cta) || ''} href={validDestination(c.href) ? c.href : ''} sponsored={c.sponsored} premium={c.placementId === 'after-spotlight-video'} />
            </div>}
          </> : <>
          {creative}
          {c.placementId === 'home-campaign' && <>
            <Field label="Phone artwork" hint="Optional, 732 × 196. Without it the desktop strip is used, which is hard to read on a phone.">{(p) => <Select {...p} value={c.creativeSrcMobile ?? ''} onChange={(e) => setC({ ...c, creativeSrcMobile: e.target.value || undefined })}><option value="">Same as desktop</option>{options.map((src) => <option key={src} value={src}>{src.startsWith('/img/') ? `Uploaded ${src.split('/')[2]!.slice(3, 11)}` : src.split('/').pop()}</option>)}</Select>}</Field>
            <div style={{ alignSelf: 'end' }}>
              <input ref={phoneInput} type="file" accept={IMAGE_MIME.join(',')} hidden onChange={(e) => upload(e.target.files?.[0], true)} data-testid="phone-creative-upload" />
              <Button icon={<Upload size={15} aria-hidden />} busy={uploading} onClick={() => phoneInput.current?.click()}>Upload phone artwork</Button>
            </div>
          </>}
          {c.creativeSrc && (
            <div className={ui.full} style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
              <figure style={{ margin: 0, flex: '1 1 320px', minWidth: 0 }}><img src={staffImageSrc(c.creativeSrc)} alt="Creative preview, desktop width" style={{ maxHeight: 160, maxWidth: '100%', border: '1px solid var(--a-border)', borderRadius: 4 }} /><figcaption className={s.sub}>Desktop</figcaption></figure>
              <figure style={{ margin: 0, width: 160 }}><img src={staffImageSrc(c.creativeSrcMobile || c.creativeSrc)} alt="Creative preview, mobile width" style={{ width: '100%', border: '1px solid var(--a-border)', borderRadius: 4 }} /><figcaption className={s.sub}>Mobile</figcaption></figure>
            </div>
          )}
          </>}
          <Field label="Click-through URL" required className={ui.full} error={errors.href}>{(p) => <TextInput {...p} type="url" value={c.href} onChange={(e) => setC({ ...c, href: e.target.value })} />}</Field>
          <Field label="Starts (Asia/Dhaka)" required error={errors.start}>{(p) => <TextInput {...p} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
          <Field label="Ends (Asia/Dhaka)" required error={errors.end}>{(p) => <TextInput {...p} type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />}</Field>
          <div className={ui.full}><Checkbox label="Sponsored content — show a “Sponsored” label to readers" checked={c.sponsored} onChange={(e) => setC({ ...c, sponsored: e.target.checked })} /></div>
          <div className={ui.full}><Switch checked={c.paused} onChange={(v) => setC({ ...c, paused: v })} label="Paused" /></div>
        </div>
      </Modal>
      <ConfirmDialog open={confirmClose} title="Discard changes?" message="This campaign has unsaved changes." confirmLabel="Discard" onCancel={() => setConfirmClose(false)} onConfirm={() => { setConfirmClose(false); onClose(); }} />
    </>
  );
}
