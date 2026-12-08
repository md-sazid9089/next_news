'use client';

import { KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { AdminLink } from '../components/shell/AdminLink';
import { Badge, Button, Card, EmptyState, ErrorState, Field, LoadingRows, Modal, Notice, PageHeader, Stat, Tabs, TextInput, ui } from '../components/ui';
import { adminService } from '../data/service';
import { useAsync } from '../hooks/useAsync';
import { formatDateTime, relativeTime } from '../utils';
import { ACTION_TONE } from './lookups';
import s from './screens.module.css';

export interface SecurityAuthEvent { id: number; at: string; type: string; ip: string; agent: string }
export interface SecurityProps {
  mode: 'env-hash' | 'dev-mock' | 'unconfigured';
  production: boolean;
  session: { id: string; issuedAt: string; expiresAt: string; ttlHours: number };
  events: SecurityAuthEvent[];
  policy: { maxFailures: number; windowMinutes: number; stepTtlMinutes: number };
}

const EVENT_LABEL: Record<string, { label: string; tone: 'green' | 'red' | 'amber' | 'gray' }> = {
  'access-key-accepted': { label: 'Access key accepted', tone: 'green' },
  'access-key-rejected': { label: 'Access key rejected', tone: 'red' },
  'super-key-accepted': { label: 'Signed in', tone: 'green' },
  'super-key-rejected': { label: 'Super Admin key rejected', tone: 'red' },
  'locked-out': { label: 'Locked out', tone: 'amber' },
  'signed-out': { label: 'Signed out', tone: 'gray' },
};

type Tab = 'account' | 'session' | 'logins' | 'failed' | 'content' | 'publishing';

export function SecurityScreen(props: SecurityProps) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('account');
  const [rotate, setRotate] = useState<'access' | 'super' | null>(null);
  const failed = props.events.filter((e) => e.type.endsWith('rejected') || e.type === 'locked-out');
  const logins = props.events.filter((e) => !failed.includes(e));
  const activity = useAsync(() => adminService.listActivity(200), []);
  const publishing = useMemo(() => (activity.data ?? []).filter((a) => ['published', 'scheduled', 'unpublished'].includes(a.action)), [activity.data]);
  const content = useMemo(() => (activity.data ?? []).filter((a) => !['published', 'scheduled', 'unpublished'].includes(a.action)), [activity.data]);

  return (
    <>
      <PageHeader eyebrow="System" title="Security & Audit" description="Super Admin access, sessions, authentication attempts and change history." actions={<Button icon={<RefreshCw size={15} aria-hidden />} onClick={() => { router.refresh(); activity.reload(); }}>Refresh</Button>} />
      <div className={s.stack}>
        {props.mode === 'dev-mock' && <Notice tone="warning"><strong>Development mock authentication is active.</strong> It is disabled automatically in production builds, which require hashed keys in server environment variables.</Notice>}
        <div className={s.statGrid} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
          <Stat label="Authentication" value={props.mode === 'env-hash' ? 'Server keys' : props.mode === 'dev-mock' ? 'Dev mock' : 'Not configured'} icon={<ShieldCheck size={15} />} />
          <Stat label="Session expires" value={relativeTime(props.session.expiresAt)} meta={formatDateTime(props.session.expiresAt)} />
          <Stat label="Successful sign-ins" value={props.events.filter((e) => e.type === 'super-key-accepted').length} meta="Since server start" />
          <Stat label="Failed attempts" value={failed.length} meta={`Lockout after ${props.policy.maxFailures} in ${props.policy.windowMinutes} min`} />
        </div>
        <Card flush>
          <div style={{ padding: '0 12px' }}>
            <Tabs idPrefix="sec" label="Security sections" value={tab} onChange={setTab} items={[
              { id: 'account', label: 'Account & keys' }, { id: 'session', label: 'Session' }, { id: 'logins', label: 'Login activity', count: logins.length },
              { id: 'failed', label: 'Failed attempts', count: failed.length }, { id: 'content', label: 'Content history' }, { id: 'publishing', label: 'Publishing history' },
            ]} />
          </div>
          <div id="sec-panel" role="tabpanel" aria-labelledby={`sec-tab-${tab}`}>
            {tab === 'account' && (
              <div style={{ padding: 18 }} className={s.stack}>
                <dl className={s.defList}>
                  <dt>Account</dt><dd>Super Admin</dd>
                  <dt>Access level</dt><dd>Full system access — the only role in this phase</dd>
                  <dt>Sign-in</dt><dd>Two server-verified keys (Admin Access Key, then Super Admin Key)</dd>
                  <dt>Key storage</dt><dd>{props.mode === 'env-hash' ? 'SHA-256 hashes in server-only environment variables' : props.mode === 'dev-mock' ? 'Development values from local server env (not for production)' : 'Not configured — sign-in is disabled'}</dd>
                </dl>
                <div className={s.grid2}>
                  {(['access', 'super'] as const).map((k) => (
                    <Card key={k} title={k === 'access' ? 'Admin Access Key' : 'Super Admin Key'} subtitle={k === 'access' ? 'Step 1 of sign-in' : 'Step 2 of sign-in'} actions={<Badge tone={props.mode === 'unconfigured' ? 'red' : 'green'}>{props.mode === 'unconfigured' ? 'Missing' : 'Configured'}</Badge>}>
                      <p className={s.small} style={{ marginTop: 0 }}>The key value is never shown or stored in the browser. Rotation is done on the server.</p>
                      <Button size="sm" icon={<KeyRound size={14} aria-hidden />} onClick={() => setRotate(k)}>Rotate key</Button>
                    </Card>
                  ))}
                </div>
              </div>
            )}
            {tab === 'session' && (
              <div style={{ padding: 18 }}>
                <dl className={s.defList}>
                  <dt>Session ID</dt><dd><code>{props.session.id}</code></dd>
                  <dt>Signed in</dt><dd>{formatDateTime(props.session.issuedAt)}</dd>
                  <dt>Expires</dt><dd>{formatDateTime(props.session.expiresAt)} ({props.session.ttlHours} h maximum)</dd>
                  <dt>Cookie</dt><dd>HTTP-only · SameSite=Strict · {props.production ? 'Secure · ' : ''}scoped to the console path · signed (HMAC-SHA256)</dd>
                  <dt>Key step window</dt><dd>{props.policy.stepTtlMinutes} minutes between the two keys</dd>
                </dl>
                <div style={{ marginTop: 16 }}><Notice tone="info">Revoking other sessions requires a server-side session store. Rotating the session secret signs out every session immediately.</Notice></div>
              </div>
            )}
            {(tab === 'logins' || tab === 'failed') && <AuthTable events={tab === 'logins' ? logins : failed} empty={tab === 'logins' ? 'No sign-in activity since the server started.' : 'No failed attempts recorded.'} />}
            {(tab === 'content' || tab === 'publishing') && (
              activity.error ? <ErrorState error={activity.error} onRetry={activity.reload} /> : activity.loading ? <LoadingRows rows={5} /> : (
                <HistoryTable entries={tab === 'content' ? content : publishing} />
              )
            )}
          </div>
        </Card>
        <p className={s.small + ' ' + s.muted}>Authentication events are kept in server memory for this frontend phase and reset when the server restarts. IP addresses are masked.</p>
      </div>
      <RotateKeyModal which={rotate} onClose={() => setRotate(null)} />
    </>
  );
}

function AuthTable({ events, empty }: { events: SecurityAuthEvent[]; empty: string }) {
  if (!events.length) return <EmptyState title={empty} />;
  return (
    <div className={ui.tableWrap}>
      <table className={`${ui.table} ${ui.stackTable}`}>
        <thead><tr><th scope="col">Event</th><th scope="col">When</th><th scope="col">IP (masked)</th><th scope="col">Browser</th></tr></thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id} data-testid="auth-event">
              <td data-label="Event"><Badge tone={EVENT_LABEL[e.type]?.tone ?? 'gray'}>{EVENT_LABEL[e.type]?.label ?? e.type}</Badge></td>
              <td data-label="When" className={s.nowrap} title={formatDateTime(e.at)}>{relativeTime(e.at)}</td>
              <td data-label="IP"><code>{e.ip}</code></td>
              <td data-label="Browser" className={s.small}>{e.agent || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HistoryTable({ entries }: { entries: Awaited<ReturnType<typeof adminService.listActivity>> }) {
  if (!entries.length) return <EmptyState title="No history yet" />;
  return (
    <div className={ui.tableWrap}>
      <table className={`${ui.table} ${ui.stackTable}`}>
        <thead><tr><th scope="col">Action</th><th scope="col">Item</th><th scope="col">Detail</th><th scope="col">When</th></tr></thead>
        <tbody>
          {entries.map((a) => (
            <tr key={a.id}>
              <td data-label="Action"><Badge tone={ACTION_TONE[a.action]} plain>{a.action}</Badge>{a.lang && <div className={s.sub}>{a.lang === 'bn' ? 'Bangla' : 'English'}</div>}</td>
              <td data-label="Item" lang={a.lang}>{a.targetId && /^[a-z]+\d+$/i.test(a.targetId) ? <AdminLink to={`/articles/${a.targetId}`}>{a.target}</AdminLink> : a.target}</td>
              <td data-label="Detail" className={s.small}>{a.detail}</td>
              <td data-label="When" className={s.nowrap} title={formatDateTime(a.at)}>{relativeTime(a.at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RotateKeyModal({ which, onClose }: { which: 'access' | 'super' | null; onClose: () => void }) {
  const [value, setValue] = useState('');
  const [hash, setHash] = useState('');
  const [error, setError] = useState<string | null>(null);
  const envName = which === 'super' ? 'TNN_SUPER_ADMIN_KEY_SHA256' : 'TNN_ADMIN_ACCESS_KEY_SHA256';
  const close = () => { setValue(''); setHash(''); setError(null); onClose(); };
  const generate = async () => {
    if (value.length < 24) { setError('Use at least 24 characters. A password manager–generated passphrase is recommended.'); return; }
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    setHash([...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''));
    setValue('');
  };
  return (
    <Modal open={which !== null} onClose={close} title={`Rotate ${which === 'super' ? 'Super Admin Key' : 'Admin Access Key'}`} footer={<Button onClick={close}>Close</Button>}>
      <div className={s.stack} style={{ gap: 14 }}>
        <ol className={s.small} style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
          <li>Generate a new long random key and store it in your password manager.</li>
          <li>Compute its SHA-256 hash below (computed in this browser; nothing is sent).</li>
          <li>Set <code>{envName}</code> to the hash in the hosting provider’s server environment and redeploy.</li>
          <li>Optionally rotate <code>TNN_ADMIN_SESSION_SECRET</code> to sign out all sessions.</li>
        </ol>
        <Field label="New key" error={error} hint="Cleared after hashing.">
          {(p) => <TextInput {...p} type="password" autoComplete="new-password" value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} data-autofocus />}
        </Field>
        <div><Button variant="primary" onClick={generate} disabled={!value}>Compute hash</Button></div>
        {hash && <Field label={`${envName} value`}>{(p) => <TextInput {...p} readOnly value={hash} onFocus={(e) => e.target.select()} />}</Field>}
        <Notice tone="warning">Hashing a key only prepares the value. The panel cannot change server secrets; that requires access to the deployment environment.</Notice>
      </div>
    </Modal>
  );
}
