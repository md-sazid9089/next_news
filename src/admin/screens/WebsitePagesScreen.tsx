'use client';

import { useState } from 'react';
import { defaults, fields } from '@/lib/websitePages';
import { adminService, inbox, type EnquiryStatus } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import { Button, Card, ErrorState, Field, LoadingRows, PageHeader, TextArea, TextInput, ui, useToast } from '../components/ui';
import { useUnsavedChanges } from '../components/shell/AdminContext';
import type { Lang, SiteSettings } from '../types';
import s from './screens.module.css';

const statuses = ['unread', 'read', 'archived'] as const;

function Inbox() {
  const [status, select] = useState<EnquiryStatus>('unread');
  const [offset, move] = useState(0);
  const data = useAsync(() => inbox(status, offset), [status, offset]);
  const toast = useToast();
  async function change(id: string, next: EnquiryStatus) {
    try {
      await inbox(next, 0, id);
      if (offset && data.data?.length === 1) move(offset - 20);
      else data.reload();
    } catch { toast('Could not update message.', 'error'); }
  }
  return <Card title="Contact inbox">
    <div className={ui.toolbar}>{statuses.map(v => <Button key={v} variant={status === v ? 'primary' : 'ghost'} onClick={() => { select(v); move(0); data.reload(); }}>{v}</Button>)}</div>
    {data.error ? <ErrorState error={data.error} onRetry={data.reload}/> : data.loading ? <LoadingRows rows={2}/> :
      data.data?.length ? data.data.slice(0,20).map(m => <details key={m.id} style={{ borderBottom: '1px solid var(--a-border)', paddingBlock: 14, overflowWrap: 'anywhere' }}>
        <summary style={{ cursor: 'pointer' }}>{m.subject} · {m.name} · {new Date(m.created_at).toLocaleString()}</summary>
        <p>{m.email} · {m.category} · Email {m.delivery}</p>
        <p style={{ whiteSpace: 'pre-wrap', marginBlock: 16 }}>{m.message}</p>
        {statuses.filter(v => v !== status).map(v => <Button key={v} onClick={() => change(m.id, v)}>{v === 'archived' ? 'Archive' : 'Mark ' + v}</Button>)}
      </details>) : <p>No messages in this folder.</p>}
    {offset > 0 && <Button onClick={() => move(offset - 20)}>Previous</Button>}
    {(data.data?.length ?? 0) > 20 && <Button onClick={() => move(offset + 20)}>Next</Button>}
  </Card>;
}

function Editor({ initial }: { initial: SiteSettings }) {
  const [saved, save] = useState(initial);
  const [v, set] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
  const toast = useToast();
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  useUnsavedChanges('website-pages', dirty);
  const pages = v.pages ?? defaults;
  async function submit() {
    setBusy(true);
    try {
      const current = await adminService.getSettings();
      const result = await adminService.saveSettings({ ...current, pages, contactEmail: v.contactEmail, facebookUrl: v.facebookUrl, xUrl: v.xUrl });
      save(result); set(result); toast('Website pages saved.');
    } catch (e) { toast(e instanceof Error ? e.message : 'Save failed.', 'error'); }
    finally { setBusy(false); }
  }
  return <Card title="About Us and Contact Us" actions={<Button variant="primary" onClick={submit} busy={busy} disabled={!dirty}>Save pages</Button>}>
    <div className={ui.toolbar}>{(['en','bn'] as const).map(l => <Button key={l} variant={l === lang ? 'primary' : 'ghost'} onClick={() => setLang(l)}>{l === 'en' ? 'English' : 'বাংলা'}</Button>)}</div>
    <div className={ui.formGrid}>
      {fields.map((key, i) => <Field key={key} label={['Introduction','Summary','Newsroom details (optional)','Accuracy','Fairness','Corrections','Get in touch','News tips','Report a correction','Form introduction'][i]!}>
        {p => <TextArea {...p} rows={3} lang={lang} maxLength={1200} value={pages[lang][key]} onChange={e => set({ ...v, pages: { ...pages, [lang]: { ...pages[lang], [key]: e.target.value } } })}/>}</Field>)}
      {(['contactEmail','facebookUrl','xUrl'] as const).map((k,i) => <Field key={k} label={['Public email','Facebook URL','X URL'][i]!}>
        {p => <TextInput {...p} value={v[k] ?? ''} onChange={e => set({ ...v, [k]: e.target.value })}/>}</Field>)}
    </div>
  </Card>;
}

export function WebsitePagesScreen() {
  const data = useAsync(() => adminService.getSettings(), []);
  return <><PageHeader title="Website Pages" description="Manage public pages and reader enquiries."/>
    <div className={s.stack}><Inbox/>{data.error ? <ErrorState error={data.error} onRetry={data.reload}/> : data.data ? <Editor initial={data.data}/> : <LoadingRows rows={4}/>}</div></>;
}
