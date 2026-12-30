'use client';

import { ArrowUp, CircleAlert, CircleCheck, ExternalLink, Info, Plus } from 'lucide-react';
import { useState } from 'react';
import { Paper } from '@/components/epaper/Paper';
import { Calendar } from '@/components/calendar/Calendar';
import { PAGE_NAMES, PAGE_ROOM } from '@/epaper/pages';
import type { Candidate, EditionStatus, EditionSummary, EditionView } from '@/epaper/types';
import { addDays, dhakaDay } from '@/lib/archive';
import { dayDate, formatLongDate } from '@/lib/edition';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, LoadingRows, Modal, Notice, PageHeader, TextInput, useToast, type Tone } from '../components/ui';
import { AdminServiceError } from '../data/contract';
import { desk, staffImageSrc } from '../data/service';
import { useAsync, useDebounced } from '../hooks/useAsync';
import type { Lang } from '../types';
import { formatDate, fromDhakaInput } from '../utils';
import d from './desk.module.css';

const STATUS: Record<EditionStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'gray' }, scheduled: { label: 'Scheduled', tone: 'blue' }, published: { label: 'Published', tone: 'green' }, withdrawn: { label: 'Withdrawn', tone: 'red' },
};
const pages = PAGE_NAMES.en;
const longDate = (day: string) => formatLongDate(dayDate(day));
const today = () => dhakaDay(new Date().toISOString());
type Dialog = 'new' | 'all' | 'publish' | 'withdraw' | 'delete' | 'refill' | { replace: string | null } | null;

/** Builds the eight-page paper: stories are chosen here, the layout follows, and every page is checked before it goes out. */
export function EpaperScreen() {
  const toast = useToast();
  const [lang, setLang] = useState<Lang>('en');
  const [chosen, setChosen] = useState<{ lang: Lang; id: string } | null>(null);
  const [page, setPage] = useState(0);
  const [story, setStory] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const list = useAsync(async () => ({ lang, items: await desk<EditionSummary[]>('listEditions', lang) }), [lang]);
  const items = list.data?.lang === lang ? list.data.items : null;
  const id = chosen?.lang === lang ? chosen.id : items?.[0]?.id ?? '';
  const loaded = useAsync(async () => (id ? desk<EditionView>('getEdition', id) : null), [id]);
  const e = loaded.data?.id === id ? loaded.data : null;

  const open = (next: { lang: Lang; id: string } | null) => { setChosen(next); setPage(0); setStory(''); };
  /** Sends one change; every answer is the whole edition, so the screen never guesses. */
  const change = async (method: string, args: unknown[], done?: string): Promise<boolean> => {
    if (!e) return false;
    setBusy(true);
    try {
      const next = await desk<EditionView>(method, e.id, e.version, ...args);
      loaded.setData(next);
      if (next.status !== e.status || next.revision !== e.revision) list.reload();
      if (done) toast(done);
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save the edition.', 'error');
      if (err instanceof AdminServiceError && err.code === 'conflict') loaded.reload();
      return false;
    } finally {
      setBusy(false);
    }
  };
  const setIds = (ids: string[], done?: string) => change('setEditionPage', [page, ids], done);
  const create = async (forLang: Lang, date: string) => {
    setBusy(true);
    try {
      const made = await desk<EditionView>('createEdition', forLang, date);
      setLang(forLang);
      open({ lang: forLang, id: made.id });
      setDialog(null);
      list.reload();
      toast('Edition created. Review its eight pages.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not create the edition.', 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!e) return;
    setBusy(true);
    try {
      await desk('deleteEdition', e.id, e.version);
      open(null);
      setDialog(null);
      list.reload();
      toast('Draft deleted.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete the draft.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const ids = e?.ids[page] ?? [];
  const checks = e?.checks[page] ?? [];
  const blocked = checks.some((c) => c.level === 'blocker');
  const total = e?.ids.flat().length ?? 0;
  const done = e?.reviewed.filter(Boolean).length ?? 0;
  const failed = list.error ?? loaded.error;

  return (
    <>
      <PageHeader eyebrow="Publishing" title="E-paper" description="Eight pages, filled from published stories. Nothing reaches readers until you publish."
        actions={<><LanguageSwitch value={lang} disabled={busy} onChange={(l) => { setLang(l); open(null); }} /><Button onClick={() => setDialog('all')} disabled={!items?.length}>All editions</Button><Button variant="primary" icon={<Plus size={16} aria-hidden />} onClick={() => setDialog('new')}>New edition</Button></>} />

      {failed ? <ErrorState error={failed} onRetry={() => { list.reload(); loaded.reload(); }} /> : !items || (id && !e) ? <LoadingRows rows={8} /> : !e ? (
        <Card><EmptyState title={`No ${lang === 'bn' ? 'Bangla' : 'English'} editions yet`} text="Choose a date and the pages fill from the stories published up to that day." action={<Button variant="primary" onClick={() => setDialog('new')}>New edition</Button>} /></Card>
      ) : (
        <>
          <Card>
            <div className={d.line}>
              <div>
                <span className={d.pair}><h2 className={d.title}>{longDate(e.date)}</h2><Badge tone={STATUS[e.status].tone}>{STATUS[e.status].label}</Badge></span>
                <p className={d.sub}>{total} {total === 1 ? 'story' : 'stories'} · {done} of 8 pages reviewed{e.publishAt && ` · goes out ${formatDate(e.publishAt)}`}</p>
              </div>
              <span className={d.pair}>
                {e.live && <a href={`${lang === 'bn' ? '/bn' : ''}/e-paper/${e.date}`} target="_blank" rel="noreferrer">Reader view <ExternalLink size={13} aria-hidden /></a>}
                {(e.live || e.status === 'scheduled') && <Button onClick={() => setDialog('withdraw')}>{e.live ? 'Withdraw' : 'Cancel schedule'}</Button>}
                {e.status === 'draft' && !e.publishedAt && <Button variant="ghost" onClick={() => setDialog('delete')}>Delete draft</Button>}
                {e.status !== 'published' || e.changed ? <Button variant="primary" onClick={() => setDialog('publish')}>{e.live ? 'Review & publish update' : 'Review & publish'}</Button> : null}
              </span>
            </div>
          </Card>
          {e.changed && <div style={{ marginTop: 12 }}><Notice tone="warning">Readers still see the published version. Publish an update to replace it.</Notice></div>}

          <nav className={d.pages} aria-label="Pages">
            {pages.map((name, i) => {
              const problem = e.checks[i]!.some((c) => c.level === 'blocker');
              return (
                <button key={name} type="button" className={d.page} aria-current={i === page ? 'page' : undefined} onClick={() => { setPage(i); setStory(''); }}>
                  <small>{String(i + 1).padStart(2, '0')}</small><b>{name}</b>
                  <small className={e.reviewed[i] ? d.ok : problem ? d.bad : undefined}>{e.reviewed[i] ? '✓ Reviewed' : problem ? 'Needs work' : 'Review'}</small>
                </button>
              );
            })}
          </nav>

          <div className={d.builder}>
            <div className={d.proof} aria-busy={busy} data-testid="proof">
              <div className={d.sheet}><Paper page={e.pages[page]!} index={page} date={e.date} lang={lang} stories={e.stories} shown={640} imageSrc={staffImageSrc} onStory={setStory} selected={story} eager /></div>
            </div>
            <div className={d.stack}>
              <Card title={pages[page]!} subtitle={`${ids.length} of ${PAGE_ROOM[page]} stories. The first one is the lead.`} flush
                actions={<Button size="sm" icon={<Plus size={14} aria-hidden />} disabled={busy || ids.length >= PAGE_ROOM[page]!} onClick={() => setDialog({ replace: null })}>Add story</Button>}>
                {ids.map((x, i) => (
                  <div key={x} className={d.slot} data-on={story === x ? '' : undefined} data-testid="slot">
                    <span className={d.sub}>{i ? `Story ${i + 1}` : 'Lead story'}{e.stories[x]?.section && ` · ${e.stories[x]!.section}`}</span>
                    <b className={d.story} lang={lang}>{e.stories[x]?.headline}</b>
                    <span className={d.pair}>
                      {i > 0 && <Button size="sm" icon={<ArrowUp size={14} aria-hidden />} disabled={busy} onClick={() => setIds([x, ...ids.filter((y) => y !== x)], 'Lead story changed.')}>Lead</Button>}
                      {i > 1 && <Button size="sm" disabled={busy} onClick={() => setIds(ids.map((y, n) => (n === i - 1 ? x : n === i ? ids[i - 1]! : y)))}>Move up</Button>}
                      <Button size="sm" disabled={busy} onClick={() => setDialog({ replace: x })}>Replace</Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => setIds(ids.filter((y) => y !== x))}>Remove</Button>
                    </span>
                  </div>
                ))}
                {!ids.length && <EmptyState title="No stories on this page" text="Add a published story." />}
              </Card>
              <Card title="Page checks">
                <Checks items={checks} />
                <div className={d.line} style={{ marginTop: 14 }}>
                  <Button variant={e.reviewed[page] ? 'secondary' : 'primary'} busy={busy} disabled={blocked && !e.reviewed[page]} onClick={() => change('reviewEditionPage', [page, !e.reviewed[page]])}>{e.reviewed[page] ? 'Reopen review' : 'Mark reviewed'}</Button>
                  {page < 7 && <Button onClick={() => { setPage(page + 1); setStory(''); }}>Next page</Button>}
                </div>
              </Card>
              <Button variant="ghost" disabled={busy} onClick={() => setDialog('refill')}>Fill all pages again</Button>
            </div>
          </div>

          <Modal open={typeof dialog === 'object' && dialog !== null} title={typeof dialog === 'object' && dialog?.replace ? 'Replace story' : 'Add a story'} onClose={() => setDialog(null)} wide>
            {typeof dialog === 'object' && dialog && <Picker edition={e} page={page} busy={busy} onPick={async (x) => {
              const next = dialog.replace ? ids.map((y) => (y === dialog.replace ? x : y)) : [...ids, x];
              if (await setIds(next, 'Page updated.')) { setStory(x); setDialog(null); }
            }} />}
          </Modal>
          <Modal open={dialog === 'publish'} title={e.live ? 'Publish an update' : 'Review and publish'} onClose={() => setDialog(null)} dismissable={!busy}>
            {dialog === 'publish' && <Publish edition={e} busy={busy} onOpenPage={(i) => { setPage(i); setDialog(null); }} onPublish={async (at) => {
              if (await change('publishEdition', [at], at ? 'Edition scheduled.' : 'Edition published. The PDF is ready.')) setDialog(null);
            }} />}
          </Modal>
          <ConfirmDialog open={dialog === 'withdraw'} busy={busy} title={e.live ? 'Withdraw this edition?' : 'Cancel the schedule?'} confirmLabel={e.live ? 'Withdraw' : 'Cancel schedule'}
            message={e.live ? 'Readers can no longer open it or its PDF. The edition stays here and can be published again.' : 'The edition goes back to draft and is not published.'}
            onCancel={() => setDialog(null)} onConfirm={async () => { if (await change('withdrawEdition', [], e.live ? 'Edition withdrawn.' : 'Schedule cancelled.')) setDialog(null); }} />
          <ConfirmDialog open={dialog === 'refill'} busy={busy} title="Fill all pages again?" confirmLabel="Fill again" message="Your choices on all eight pages are replaced with an automatic selection."
            onCancel={() => setDialog(null)} onConfirm={async () => { if (await change('autofillEdition', [], 'Pages filled again.')) setDialog(null); }} />
          <ConfirmDialog open={dialog === 'delete'} busy={busy} title="Delete this draft?" confirmLabel="Delete draft" message="The draft edition is removed. The stories themselves are not affected." onCancel={() => setDialog(null)} onConfirm={remove} />
        </>
      )}

      <Modal open={dialog === 'new'} title="New edition" onClose={() => setDialog(null)} dismissable={!busy}>
        {dialog === 'new' && <NewEdition lang={lang} busy={busy} onCreate={create} />}
      </Modal>
      <Modal open={dialog === 'all'} title="All editions" onClose={() => setDialog(null)}>
        {items?.map((x) => (
          <div key={x.id} className={d.item}>
            <div className={d.grow}><b>{longDate(x.date)}</b><p className={d.sub}>{x.stories} stories{x.publishAt && ` · goes out ${formatDate(x.publishAt)}`}</p></div>
            <Badge tone={STATUS[x.status].tone}>{STATUS[x.status].label}</Badge>
            <Button size="sm" onClick={() => { open({ lang, id: x.id }); setDialog(null); }}>Open</Button>
          </div>
        ))}
      </Modal>
    </>
  );
}

function Checks({ items }: { items: EditionView['checks'][number] }) {
  if (!items.length) return <ul className={d.checks}><li className={d.good}><CircleCheck size={15} aria-hidden />Every story fits and nothing is missing.</li></ul>;
  return (
    <ul className={d.checks}>
      {items.map((c) => <li key={c.text} className={c.level === 'blocker' ? d.blocker : d.notice}>{c.level === 'blocker' ? <CircleAlert size={15} aria-label="Problem" /> : <Info size={15} aria-label="Note" />}<span>{c.text}</span></li>)}
    </ul>
  );
}

function Picker({ edition, page, busy, onPick }: { edition: EditionView; page: number; busy: boolean; onPick: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const term = useDebounced(query, 300);
  const found = useAsync(() => desk<Candidate[]>('editionCandidates', edition.id, page, term), [edition.id, page, term]);
  return (
    <>
      <TextInput type="search" aria-label="Search published stories" placeholder="Search published stories" value={query} onChange={(ev) => setQuery(ev.target.value)} autoFocus />
      <p className={d.sub} style={{ marginTop: 8 }}>Stories already in this edition are left out.</p>
      {found.error ? <ErrorState error={found.error} onRetry={found.reload} /> : !found.data ? <LoadingRows rows={4} /> : (
        <div className={d.entries} aria-busy={found.loading}>
          {found.data.map((c) => (
            <div key={c.id} className={d.item} data-testid="candidate">
              {c.image && <img src={staffImageSrc(c.image)} alt="" loading="lazy" />}
              <div className={d.grow}><span className={d.sub}>{c.section} · {formatDate(c.publishedAt)}</span><b className={d.story} lang={edition.lang}>{c.headline}</b></div>
              <Button size="sm" disabled={busy} onClick={() => onPick(c.id)}>Use</Button>
            </div>
          ))}
          {!found.data.length && <EmptyState title="No published story found" text="Try another word." />}
        </div>
      )}
    </>
  );
}

function Publish({ edition: e, busy, onOpenPage, onPublish }: { edition: EditionView; busy: boolean; onOpenPage: (page: number) => void; onPublish: (at: string | null) => void }) {
  const [at, setAt] = useState('');
  const open = e.reviewed.flatMap((ok, i) => (ok ? [] : [i]));
  const notes = e.checks.flatMap((c, i) => c.map((x) => ({ ...x, text: `${pages[i]}: ${x.text}` })));
  return (
    <div className={d.stack}>
      {open.length ? (
        <Notice tone="warning"><strong>{open.length} {open.length === 1 ? 'page is' : 'pages are'} not reviewed yet.</strong><span className={d.pair} style={{ marginTop: 8 }}>{open.map((i) => <Button key={i} size="sm" onClick={() => onOpenPage(i)}>{i + 1}. {pages[i]}</Button>)}</span></Notice>
      ) : <Notice tone="success">All eight pages are reviewed.</Notice>}
      {notes.length > 0 && <Checks items={notes} />}
      {!e.live && <Field label="Schedule (Dhaka time)" hint="Leave empty to publish now.">{(p) => <TextInput {...p} type="datetime-local" value={at} onChange={(ev) => setAt(ev.target.value)} />}</Field>}
      <p className={d.sub}>Publishing keeps a copy of the pages and makes one PDF. Later changes to a story do not alter this edition.</p>
      <div className={d.line}><span /><Button variant="primary" busy={busy} disabled={open.length > 0} onClick={() => onPublish(at ? fromDhakaInput(at) ?? null : null)}>{at ? 'Schedule edition' : e.live ? 'Publish update' : 'Publish now'}</Button></div>
    </div>
  );
}

function NewEdition({ lang: initial, busy, onCreate }: { lang: Lang; busy: boolean; onCreate: (lang: Lang, date: string) => void }) {
  const [lang, setLang] = useState(initial);
  const [date, setDate] = useState(today);
  const taken = useAsync(async () => Object.fromEntries((await desk<EditionSummary[]>('listEditions', lang)).map((x) => [x.date, 1])), [lang]);
  return (
    <div className={d.stack}>
      <LanguageSwitch value={lang} onChange={setLang} disabled={busy} />
      <div style={{ '--ink': 'var(--a-navy-800)', '--soft': 'var(--a-navy-50)' } as React.CSSProperties}>
        <Calendar locale="en" days={taken.data ?? {}} first="2025-01-01" today={today()} last={addDays(today(), 60)} selected={date} allowEmpty describe={(n) => (n ? 'has an edition' : 'no edition')} onPick={setDate} />
      </div>
      {taken.data?.[date] ? <Notice tone="warning">There is already an edition for this date. Open it from All editions.</Notice> : <p className={d.sub}>The pages fill from stories published in the seven days up to {longDate(date)}. No story appears twice, and short pages stay short.</p>}
      <div className={d.line}><span /><Button variant="primary" busy={busy} disabled={!taken.data || Boolean(taken.data[date])} onClick={() => onCreate(lang, date)}>Create edition</Button></div>
    </div>
  );
}
