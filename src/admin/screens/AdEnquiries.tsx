'use client';

import { useState } from 'react';
import { ENQUIRY_STAGES, PLACEMENT_GROUPS, PLACEMENT_NAMES, isPlacement, type AdEnquiry, type EnquiryStage } from '@/lib/adPlacements';
import { Badge, Button, EmptyState, ErrorState, Field, LoadingRows, Notice, Select, TextArea, useToast, type Tone } from '../components/ui';
import { desk } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import type { Campaign } from '../types';
import { formatDate } from '../utils';
import d from './desk.module.css';

const STAGE: Record<EnquiryStage, { label: string; tone: Tone }> = {
  new: { label: 'New', tone: 'amber' }, contacted: { label: 'Contacted', tone: 'blue' }, quoted: { label: 'Quoted', tone: 'violet' }, won: { label: 'Won', tone: 'green' }, closed: { label: 'Closed', tone: 'gray' },
};
const placementOf = (e: AdEnquiry) => (isPlacement(e.placement) ? PLACEMENT_NAMES[e.placement].en : 'Not sure yet');

/** Advertising enquiries from the public forms: status, a private note, and a paused campaign prepared from the enquiry. */
export function Enquiries({ campaigns, onCampaign }: { campaigns: Campaign[]; onCampaign: (enquiry: AdEnquiry) => void }) {
  const [stage, setStage] = useState<EnquiryStage | 'all'>('all');
  const [offset, setOffset] = useState(0);
  const [openId, setOpenId] = useState('');
  const data = useAsync(() => desk<{ items: AdEnquiry[]; more: boolean; fresh: number }>('listAdEnquiries', stage, offset), [stage, offset]);
  const items = data.data?.items ?? [];
  const current = items.find((e) => e.id === openId) ?? items[0];

  return (
    <div className={d.pad}>
      <div className={d.line}>
        <Select value={stage} onChange={(e) => { setStage(e.target.value as typeof stage); setOffset(0); }} aria-label="Show enquiries" style={{ width: 'auto' }}>
          <option value="all">All enquiries</option>
          {ENQUIRY_STAGES.map((v) => <option key={v} value={v}>{STAGE[v].label}</option>)}
        </Select>
        <Badge tone="blue" plain>{data.data?.fresh ?? 0} new</Badge>
      </div>
      {data.error ? <ErrorState error={data.error} onRetry={data.reload} /> : !data.data ? <LoadingRows rows={4} /> : !current ? (
        <EmptyState title="No enquiries here" text="Requests sent from the Advertise page appear here." />
      ) : (
        <div className={d.inbox}>
          <div className={d.leads}>
            {items.map((e) => (
              <button key={e.id} type="button" className={d.lead} aria-current={e.id === current.id ? 'true' : undefined} onClick={() => setOpenId(e.id)} data-testid="enquiry">
                <span className={d.line}><strong>{e.name}</strong><Badge tone={STAGE[e.stage].tone} plain>{STAGE[e.stage].label}</Badge></span>
                <span className={d.sub}>{placementOf(e)} · {formatDate(e.created_at)}</span>
                <span className={`${d.sub} ${d.clamp}`}>{e.message}</span>
              </button>
            ))}
            {(offset > 0 || data.data.more) && <div className={d.line} style={{ padding: 12 }}>
              <Button size="sm" disabled={!offset} onClick={() => setOffset(offset - 30)}>Newer</Button>
              <Button size="sm" disabled={!data.data.more} onClick={() => setOffset(offset + 30)}>Older</Button>
            </div>}
          </div>
          <Detail key={current.id} enquiry={current} linked={campaigns.find((c) => c.id === current.campaign_id)} onCampaign={() => onCampaign(current)}
            onChanged={(next) => data.setData((prev) => ({ ...prev!, fresh: prev!.fresh + (next.stage === 'new' ? 1 : 0) - (current.stage === 'new' ? 1 : 0), items: prev!.items.map((x) => (x.id === next.id ? next : x)) }))} />
        </div>
      )}
    </div>
  );
}

function Detail({ enquiry: e, linked, onCampaign, onChanged }: { enquiry: AdEnquiry; linked?: Campaign; onCampaign: () => void; onChanged: (e: AdEnquiry) => void }) {
  const toast = useToast();
  const [note, setNote] = useState(e.note);
  const [busy, setBusy] = useState(false);
  const save = async (change: { stage?: EnquiryStage; note?: string }, done: string) => {
    setBusy(true);
    try {
      onChanged(await desk<AdEnquiry>('updateAdEnquiry', e.id, change));
      toast(done);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save.', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={d.detail}>
      <div className={d.line}>
        <div>
          <h2 className={d.title}>{e.name}</h2>
          <p className={d.sub}>{e.email && <a href={`mailto:${e.email}`}>{e.email}</a>}{e.email && e.phone && ' · '}{e.phone && <a href={`tel:${e.phone}`}>{e.phone}</a>}</p>
        </div>
        <Select value={e.stage} disabled={busy} onChange={(ev) => save({ stage: ev.target.value as EnquiryStage }, 'Status updated.')} aria-label="Enquiry status" style={{ width: 'auto' }}>
          {ENQUIRY_STAGES.map((v) => <option key={v} value={v}>{STAGE[v].label}</option>)}
        </Select>
      </div>
      <p className={d.message} lang={e.lang || undefined}>{e.message}</p>
      <dl className={d.facts}>
        <div><dt>Placement</dt><dd>{placementOf(e)}</dd></div>
        <div><dt>Requested dates</dt><dd>{e.preferred_dates || 'Flexible'}</dd></div>
        <div><dt>Received</dt><dd>{formatDate(e.created_at)}{e.lang && ` · ${e.lang === 'bn' ? 'Bangla' : 'English'} page`}</dd></div>
      </dl>
      <Notice>Confirm availability and price with the client before creating a campaign. An enquiry reserves no inventory.</Notice>
      <Field label="Internal note" hint="Only the newsroom sees this.">{(p) => <TextArea {...p} rows={3} maxLength={2000} value={note} onChange={(ev) => setNote(ev.target.value)} />}</Field>
      <div className={d.line}>
        <Button onClick={() => save({ note }, 'Note saved.')} busy={busy} disabled={note === e.note}>Save note</Button>
        <Button variant="primary" onClick={onCampaign}>{linked ? 'Open campaign' : 'Prepare campaign'}</Button>
      </div>
      {linked && <p className={d.sub}>Linked campaign: {linked.name}{linked.paused ? ' (paused)' : ''}</p>}
    </div>
  );
}

/** The same sizes and limits advertisers see on the Advertise page. */
export function PlacementGuide() {
  return (
    <div className={d.pad}>
      <h2 className={d.title}>What advertisers are told</h2>
      <p className={d.sub}>These sizes and file limits are shown on the public Advertise page.</p>
      {PLACEMENT_GROUPS.map((g) => (
        <div key={g.name.en} className={d.guide}>
          <div><strong>{g.name.en}</strong><p className={d.sub}>{g.where.en} {g.advice.en}</p></div>
          <div><strong>{g.size.desktop}</strong><p className={d.sub}>{g.size.mobile === g.size.desktop ? 'Desktop and phones' : `Phones: ${g.size.mobile}`} · {g.file.en} · {g.weight.desktop.en}</p></div>
        </div>
      ))}
    </div>
  );
}
