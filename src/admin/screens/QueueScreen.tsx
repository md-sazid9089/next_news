'use client';

import { CalendarClock, MessageSquareWarning, Pencil, Send, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAdmin } from '../components/shell/AdminContext';
import { AdminLink } from '../components/shell/AdminLink';
import { Badge, Button, ButtonLink, Card, ConfirmDialog, EmptyState, ErrorState, Field, LoadingRows, Modal, PageHeader, StatusBadge, Tabs, TextArea, TextInput, ui, useToast } from '../components/ui';
import { adminService } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import { useAuthorName } from '../hooks/useAuthorName';
import { LANGS, LANG_LABEL, type AdminArticle, type ArticleStatus, type Lang } from '../types';
import { attentionIssues, formatDateTime, fromDhakaInput, relativeTime, toDhakaInput } from '../utils';
import { categoryName } from './lookups';
import s from './screens.module.css';

type Lane = 'draft' | 'ready' | 'changes_requested' | 'scheduled' | 'published' | 'attention';
interface Row { article: AdminArticle; lang: Lang }

const LANES: { id: Lane; label: string; empty: string }[] = [
  { id: 'ready', label: 'Review queue', empty: 'Nothing is waiting for review.' },
  { id: 'changes_requested', label: 'Sent back', empty: 'No stories are waiting for corrections.' },
  { id: 'draft', label: 'Drafts', empty: 'No drafts. New stories start here.' },
  { id: 'scheduled', label: 'Scheduled', empty: 'No versions are scheduled.' },
  { id: 'published', label: 'Recently published', empty: 'Nothing has been published from the newsroom yet.' },
  { id: 'attention', label: 'Needs attention', empty: 'No issues. Every queued version is complete.' },
];

export function QueueScreen() {
  const { href } = useAdmin();
  const toast = useToast();
  const [lane, setLane] = useState<Lane>('ready');
  const [busy, setBusy] = useState<string | null>(null);
  const [publishRow, setPublishRow] = useState<Row | null>(null);
  const [scheduleRow, setScheduleRow] = useState<Row | null>(null);
  const [scheduleAt, setScheduleAt] = useState('');
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [noteRow, setNoteRow] = useState<Row | null>(null);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const queue = useAsync(() => adminService.listQueue(), []);
  const authorName = useAuthorName(queue.data?.map((a) => a.authorId) ?? []);
  const { setData } = queue;
  const lastJson = useRef('');

  // Near-real-time review queue without a socket service: poll every 10 s while the tab is visible and the
  // queue keeps changing, slow down to 60 s when nothing changes, and stop while the tab is hidden.
  useEffect(() => {
    let delay = 10_000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      if (document.visibilityState === 'visible') {
        try {
          const fresh = await adminService.listQueue();
          const json = JSON.stringify(fresh);
          if (json !== lastJson.current) {
            lastJson.current = json;
            setData(fresh);
            delay = 10_000;
          } else delay = Math.min(60_000, delay + 10_000);
        } catch { delay = 60_000; }
      }
      if (!stopped) timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, delay);
    const wake = () => { if (document.visibilityState === 'visible') { delay = 10_000; clearTimeout(timer); timer = setTimeout(tick, 0); } };
    document.addEventListener('visibilitychange', wake);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); };
  }, [setData]);

  const lanes = useMemo(() => {
    const out: Record<Lane, Row[]> = { draft: [], ready: [], changes_requested: [], scheduled: [], published: [], attention: [] };
    for (const article of queue.data ?? []) {
      for (const lang of LANGS) {
        const v = article.versions[lang];
        if (!v) continue;
        if (v.status !== 'archived') out[v.status].push({ article, lang });
        if (attentionIssues(article).some((i) => !i.lang || i.lang === lang) && v.status !== 'published') out.attention.push({ article, lang });
      }
    }
    out.published.sort((a, b) => (b.article.versions[b.lang]!.publishedAt ?? '').localeCompare(a.article.versions[a.lang]!.publishedAt ?? ''));
    out.published = out.published.slice(0, 15);
    out.scheduled.sort((a, b) => (a.article.versions[a.lang]!.scheduledFor ?? '').localeCompare(b.article.versions[b.lang]!.scheduledFor ?? ''));
    return out;
  }, [queue.data]);

  const act = async (row: Row, status: ArticleStatus, scheduledFor?: string, feedback?: string) => {
    const key = `${row.article.id}-${row.lang}`;
    setBusy(key);
    try {
      // Pass the text version the editor is looking at: if the writer edited it since, the server refuses.
      const reviewed = row.article.versions[row.lang]?.updatedAt;
      const updated = await adminService.setVersionStatus(row.article.id, row.lang, status, scheduledFor, reviewed, feedback);
      queue.setData((list) => (list ?? []).map((a) => (a.id === updated.id ? updated : a)));
      toast(`${LANG_LABEL[row.lang]} version ${status === 'published' ? 'published' : status === 'scheduled' ? `scheduled for ${formatDateTime(scheduledFor)}` : status === 'ready' ? 'submitted for review' : status === 'changes_requested' ? 'sent back to the writer' : 'moved to draft'}.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action failed.', 'error');
      if (err instanceof Error && 'code' in err && (err as { code?: string }).code === 'conflict') queue.reload();
    } finally {
      setBusy(null);
    }
  };

  const rows = lanes[lane];

  return (
    <>
      <PageHeader eyebrow="Content" title="Review Queue" description="Review submitted stories, then Approve & Publish or send them back. English and Bangla are handled separately. This list refreshes by itself." />
      <Card flush>
        <div style={{ padding: '0 12px' }}>
          <Tabs idPrefix="queue" label="Queue lanes" value={lane} onChange={setLane} items={LANES.map((l) => ({ id: l.id, label: l.label, count: queue.data ? lanes[l.id].length : undefined }))} />
        </div>
        <div id="queue-panel" role="tabpanel" aria-labelledby={`queue-tab-${lane}`}>
          {queue.error ? <ErrorState error={queue.error} onRetry={queue.reload} title="The queue could not load" /> : queue.loading ? <LoadingRows rows={5} label="Loading queue" /> : rows.length === 0 ? (
            <EmptyState title={LANES.find((l) => l.id === lane)!.empty} action={lane === 'draft' ? <ButtonLink href={href('/articles/new')} variant="primary">New article</ButtonLink> : undefined} />
          ) : (
            <div className={ui.tableWrap}>
              <table className={`${ui.table} ${ui.stackTable}`}>
                <thead>
                  <tr><th scope="col">Version</th><th scope="col">Section</th><th scope="col">Status</th><th scope="col">{lane === 'scheduled' ? 'Goes live' : lane === 'published' ? 'Published' : 'Updated'}</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const v = row.article.versions[row.lang]!;
                    const key = `${row.article.id}-${row.lang}`;
                    const issues = attentionIssues(row.article).filter((i) => !i.lang || i.lang === row.lang);
                    const when = lane === 'scheduled' ? v.scheduledFor : lane === 'published' ? v.publishedAt : v.updatedAt;
                    return (
                      <tr key={key} data-testid="queue-row">
                        <td data-label="Version">
                          <AdminLink to={`/articles/${row.article.id}`} className={s.headline} lang={row.lang}>{v.headline || 'Untitled'}</AdminLink>
                          <div className={s.sub}>{LANG_LABEL[row.lang]} · {authorName(row.article.authorId)}</div>
                          {row.article.breaking?.requested && <div className={s.chips}><Badge tone="red" plain>Breaking requested</Badge></div>}
                          {v.status === 'changes_requested' && v.reviewNote && <div className={s.sub} data-testid="review-note">Feedback: {v.reviewNote}</div>}
                          {issues.length > 0 && <div className={s.chips}>{issues.map((i) => <Badge key={i.code + (i.lang ?? '')} tone={i.code === 'schedule-passed' ? 'red' : 'amber'} plain>{i.label}</Badge>)}</div>}
                        </td>
                        <td data-label="Section" className={s.nowrap}>{categoryName(row.article.category)}</td>
                        <td data-label="Status"><StatusBadge status={v.status} /></td>
                        <td data-label={lane === 'scheduled' ? 'Goes live' : 'When'} className={s.nowrap} title={formatDateTime(when)}>{lane === 'scheduled' ? formatDateTime(when) : relativeTime(when)}</td>
                        <td>
                          <div className={ui.rowActions}>
                            {v.status === 'draft' && <Button size="sm" busy={busy === key} onClick={() => act(row, 'ready')}>Submit for review</Button>}
                            {v.status !== 'published' && <Button size="sm" variant="success" icon={<Send size={14} aria-hidden />} disabled={busy === key} onClick={() => setPublishRow(row)}>{v.status === 'ready' ? 'Approve & Publish' : 'Publish'}</Button>}
                            {v.status === 'ready' && <Button size="sm" icon={<MessageSquareWarning size={14} aria-hidden />} disabled={busy === key} onClick={() => { setNoteRow(row); setNote(''); setNoteError(null); }}>Request changes</Button>}
                            {v.status !== 'published' && <Button size="sm" icon={<CalendarClock size={14} aria-hidden />} disabled={busy === key} onClick={() => { setScheduleRow(row); setScheduleError(null); setScheduleAt(toDhakaInput(v.scheduledFor ?? new Date(Date.now() + 3_600_000).toISOString())); }}>{v.status === 'scheduled' ? 'Reschedule' : 'Schedule'}</Button>}
                            {(v.status === 'ready' || v.status === 'scheduled') && <Button size="sm" variant="ghost" iconOnly icon={<Undo2 size={14} aria-hidden />} disabled={busy === key} onClick={() => act(row, 'draft')}>Back to draft</Button>}
                            <ButtonLink href={href(`/articles/${row.article.id}`)} size="sm" variant="ghost" iconOnly icon={<Pencil size={14} aria-hidden />}>Edit</ButtonLink>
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
      </Card>

      <ConfirmDialog
        open={publishRow !== null}
        title="Publish this version now?"
        tone="success"
        confirmLabel="Publish now"
        message={publishRow && (
          <>
            <p style={{ marginTop: 0 }}><strong lang={publishRow.lang}>{publishRow.article.versions[publishRow.lang]!.headline}</strong> ({LANG_LABEL[publishRow.lang]}) will go live immediately.</p>
            <p style={{ marginBottom: 0 }}>The other language version is not changed.</p>
          </>
        )}
        onCancel={() => setPublishRow(null)}
        onConfirm={() => { const r = publishRow!; setPublishRow(null); void act(r, 'published'); }}
      />
      <Modal
        open={noteRow !== null}
        onClose={() => setNoteRow(null)}
        title="Request changes"
        footer={<><Button onClick={() => setNoteRow(null)}>Cancel</Button><Button variant="primary" onClick={() => {
          if (!note.trim()) { setNoteError('Tell the writer what to change.'); return; }
          const r = noteRow!; setNoteRow(null); void act(r, 'changes_requested', undefined, note.trim());
        }}>Send back to writer</Button></>}
      >
        <Field label="What should the writer change?" required error={noteError}>
          {(p) => <TextArea {...p} rows={4} maxLength={2000} value={note} onChange={(e) => { setNote(e.target.value); setNoteError(null); }} data-autofocus />}
        </Field>
      </Modal>
      <Modal
        open={scheduleRow !== null}
        onClose={() => setScheduleRow(null)}
        title="Schedule publication"
        footer={<><Button onClick={() => setScheduleRow(null)}>Cancel</Button><Button variant="primary" onClick={() => {
          const iso = fromDhakaInput(scheduleAt);
          if (!iso || new Date(iso).getTime() <= Date.now() + 60_000) { setScheduleError('Choose a time at least one minute in the future.'); return; }
          const r = scheduleRow!; setScheduleRow(null); void act(r, 'scheduled', iso);
        }}>Schedule</Button></>}
      >
        <Field label="Publish at (Asia/Dhaka)" required error={scheduleError}>
          {(p) => <TextInput {...p} type="datetime-local" value={scheduleAt} onChange={(e) => { setScheduleAt(e.target.value); setScheduleError(null); }} data-autofocus />}
        </Field>
      </Modal>
    </>
  );
}
