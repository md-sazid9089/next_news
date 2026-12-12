'use client';

import { Copy, KeyRound, Plus, RefreshCw, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, ErrorState, Field, LoadingRows, Modal, Notice, PageHeader, TextInput, ui, useToast } from '../../components/ui';
import { formatDateTime, relativeTime } from '../../utils';
import s from '../screens.module.css';
import { ReasonDialog } from './StaffScreen';
import { describeError, useStaffCall } from './useStaffCall';

interface AccessKey {
  id: string;
  name: string;
  created_at: string;
  created_by: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  revoked_reason: string | null;
  last_used_at: string | null;
  active: boolean;
}

export function AccessKeysScreen() {
  const toast = useToast();
  const { call, request, dialog } = useStaffCall();
  const [keys, setKeys] = useState<AccessKey[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [revealed, setRevealed] = useState<{ name: string; key: string } | null>(null);
  const [revoking, setRevoking] = useState<AccessKey | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await request('/api/staff/keys');
    if (res.status !== 200) setError(new Error(describeError(res.data)));
    else setKeys((res.data.keys as AccessKey[]) ?? []);
  }, [request]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const run = async (label: string, action: string, body: Record<string, unknown>, keyName: string) => {
    setBusy(label);
    try {
      const res = await call(`/api/staff/${action}`, body);
      if (res.status !== 200) {
        if (res.data.error !== 'reauth-required') toast(describeError(res.data), 'error');
        return false;
      }
      if (typeof res.data.key === 'string') setRevealed({ name: keyName, key: res.data.key });
      void load();
      return true;
    } finally {
      setBusy(null);
    }
  };

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!keys) return <LoadingRows label="Loading access keys" />;
  const activeCount = keys.filter((k) => k.active).length;

  return (
    <>
      <PageHeader
        eyebrow="System"
        title="Staff Access Keys"
        description="The shared key staff enter before their own sign-in. Keys are shown once when created and stored only as a keyed digest."
        actions={<><Button icon={<RefreshCw size={15} aria-hidden />} onClick={load}>Refresh</Button><Button variant="primary" icon={<Plus size={15} aria-hidden />} onClick={() => setCreating(true)}>New key</Button></>}
      />
      <div className={s.stack}>
        <Notice tone="info">Rotate a key on a schedule or when someone leaves: the new key is shown once, the old key stops working immediately, and people already signed in stay signed in. Revoke a key only if it was exposed; that also signs out everyone who used it.</Notice>
        <Card flush>
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead><tr><th>Name</th><th>Status</th><th>Created</th><th>Last used</th><th>Expires</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {keys.map((k) => (
                  <tr key={k.id}>
                    <td><KeyRound size={14} aria-hidden /> <strong>{k.name}</strong>{k.created_by && <><br /><span className={s.muted}>by {k.created_by}</span></>}</td>
                    <td>{k.active ? <Badge tone="green">Active</Badge> : <Badge tone="gray" title={k.revoked_reason ?? undefined}>{k.revoked_reason === 'rotated' ? 'Rotated' : k.revoked_at ? 'Revoked' : 'Expired'}</Badge>}</td>
                    <td title={formatDateTime(k.created_at)}>{relativeTime(k.created_at)}</td>
                    <td>{k.last_used_at ? relativeTime(k.last_used_at) : 'Never'}</td>
                    <td>{k.expires_at ? formatDateTime(k.expires_at) : 'No expiry'}</td>
                    <td className={ui.rowActions}>
                      {k.active && (
                        <>
                          <Button size="sm" icon={<RotateCw size={14} aria-hidden />} busy={busy === `rotate-${k.id}`} onClick={() => run(`rotate-${k.id}`, 'rotate-key', { id: k.id }, k.name)}>Rotate</Button>
                          <Button size="sm" variant="danger" disabled={activeCount <= 1} title={activeCount <= 1 ? 'The only active key cannot be revoked; rotate it instead.' : undefined} onClick={() => setRevoking(k)}>Revoke</Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Modal open={creating} title="Create a Staff Access Key" onClose={() => setCreating(false)} footer={<><Button onClick={() => setCreating(false)}>Cancel</Button><Button variant="primary" busy={busy === 'create'} disabled={!name.trim()} onClick={async () => { if (await run('create', 'create-key', { name, expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined }, name)) { setCreating(false); setName(''); setExpiresAt(''); } }}>Create key</Button></>}>
        <div style={{ display: 'grid', gap: 12 }}>
          <Field label="Name" hint="For example “Newsroom 2027” or “Night desk”.">{(p) => <TextInput {...p} id="key-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} data-autofocus />}</Field>
          <Field label="Expires (optional)">{(p) => <TextInput {...p} id="key-expiry" type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />}</Field>
        </div>
      </Modal>

      <Modal open={revealed !== null} title="Copy the new key now" onClose={() => setRevealed(null)} dismissable={false} footer={<Button variant="primary" onClick={() => setRevealed(null)} data-autofocus>I have stored the key</Button>}>
        {revealed && (
          <div style={{ display: 'grid', gap: 12 }}>
            <p style={{ margin: 0 }}>This is the only time “{revealed.name}” will be shown. Store it in your password manager and share it with staff through a separate, private channel.</p>
            <code data-testid="new-access-key" style={{ padding: '12px 14px', background: 'var(--a-navy-50)', borderRadius: 6, fontSize: 16, letterSpacing: '0.06em', wordBreak: 'break-all' }}>{revealed.key}</code>
            <div><Button size="sm" icon={<Copy size={14} aria-hidden />} onClick={() => void navigator.clipboard?.writeText(revealed.key).then(() => toast('Key copied.'))}>Copy</Button></div>
          </div>
        )}
      </Modal>

      {revoking && (
        <ReasonDialog
          title={`Revoke “${revoking.name}”?`}
          description="The key stops working immediately and everyone who signed in with it is signed out. Use this when a key may have been exposed."
          busy={busy !== null}
          onClose={() => setRevoking(null)}
          onConfirm={async (reason) => { if (await run(`revoke-${revoking.id}`, 'revoke-key', { id: revoking.id, reason }, revoking.name)) { setRevoking(null); toast('Key revoked.'); } }}
        />
      )}
      {dialog}
    </>
  );
}
