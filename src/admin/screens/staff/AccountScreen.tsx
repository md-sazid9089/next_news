'use client';

import { KeyRound, LogOut, MonitorSmartphone, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAdmin } from '../../components/shell/AdminContext';
import { Badge, Button, Card, ErrorState, Field, LoadingRows, Modal, Notice, PageHeader, TextInput, ui, useToast } from '../../components/ui';
import { formatDateTime, relativeTime } from '../../utils';
import { EnrollmentCode, RecoveryCodes } from '../LoginScreen';
import { ROLE_LABELS, type Role } from '@/staff/rbac';
import s from '../screens.module.css';
import { describeError, useStaffCall } from './useStaffCall';

interface Overview {
  user: { name: string; email: string; role: Role };
  mfa: { enabled: boolean; required: boolean; recoveryCodesLeft: number };
  currentSessionId: string;
  sessions: { id: string; created_at: string; last_seen_at: string; expires_at: string; ip_masked: string; agent: string; mfa_verified: boolean }[];
}

export function AccountScreen() {
  const { href } = useAdmin();
  const toast = useToast();
  const { call, request, dialog } = useStaffCall();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [enroll, setEnroll] = useState<{ qrSvg: string; secret: string; email: string } | null>(null);
  const [enrollCode, setEnrollCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState<string | null>(null);
  const [confirmDisable, setConfirmDisable] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const res = await request('/api/account/overview');
    if (res.status !== 200) setError(new Error(describeError(res.data)));
    else setData(res.data as unknown as Overview);
  }, [request]);

  useEffect(() => {
    // Initial load once mounted; later reloads come from user actions.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const act = async (name: string, path: string, body: unknown = {}) => {
    setBusy(name);
    try {
      return await call(path, body);
    } finally {
      setBusy(null);
    }
  };

  const startEnroll = async () => {
    const res = await act('enroll', '/api/account/enroll-start');
    if (res.status === 200) setEnroll(res.data as unknown as { qrSvg: string; secret: string; email: string });
    else if (res.data.error !== 'reauth-required') toast(describeError(res.data), 'error');
  };

  const confirmEnroll = async () => {
    const res = await act('enroll-confirm', '/api/account/enroll-confirm', { code: enrollCode });
    setEnrollCode('');
    if (res.status !== 200) return toast(describeError(res.data), 'error');
    setEnroll(null);
    setCodes((res.data.recoveryCodes as string[]) ?? []);
    toast('Two-step verification is on.');
    void load();
  };

  const regenerate = async () => {
    const res = await act('codes', '/api/account/regenerate-codes');
    if (res.status !== 200) return res.data.error === 'reauth-required' ? undefined : toast(describeError(res.data), 'error');
    setCodes((res.data.recoveryCodes as string[]) ?? []);
    void load();
  };

  const disable = async () => {
    const res = await act('disable', '/api/account/disable-mfa');
    setConfirmDisable(false);
    if (res.status !== 200) return toast(describeError(res.data), 'error');
    toast('Two-step verification is off.');
    void load();
  };

  const changePassword = async () => {
    setPwError(null);
    if (pw.next !== pw.confirm) return setPwError('The new passwords do not match.');
    const res = await act('password', '/api/account/change-password', { currentPassword: pw.current, newPassword: pw.next });
    if (res.status !== 200) return setPwError(describeError(res.data));
    setPw({ current: '', next: '', confirm: '' });
    toast('Password changed. Other sessions were signed out.');
    void load();
  };

  const revoke = async (id: string) => {
    const res = await act(`revoke-${id}`, '/api/account/revoke-session', { id });
    if (res.status !== 200) return toast(describeError(res.data), 'error');
    if (res.data.signedOut) return window.location.replace(`${href()}?reason=signed-out`);
    toast('Session signed out.');
    void load();
  };

  const signOutOthers = async () => {
    const res = await act('others', '/api/account/signout-others');
    if (res.status !== 200) return toast(describeError(res.data), 'error');
    toast(`Signed out ${String(res.data.sessions ?? 0)} other session(s).`);
    void load();
  };

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!data) return <LoadingRows label="Loading your account" />;

  return (
    <>
      <PageHeader eyebrow="Account" title="My Account" description="Your password, two-step verification and signed-in devices." actions={<Button icon={<RefreshCw size={15} aria-hidden />} onClick={load}>Refresh</Button>} />
      <div className={s.stack}>
        <Card title="Profile">
          <p style={{ margin: 0 }}><strong>{data.user.name}</strong> · {data.user.email} · <Badge tone="blue">{ROLE_LABELS[data.user.role]}</Badge></p>
          <p className={s.muted} style={{ margin: '8px 0 0' }}>Your email address and role are managed by a Super Admin.</p>
        </Card>

        <Card title="Two-step verification" subtitle="Google Authenticator codes protect your account if your password is ever exposed." actions={data.mfa.enabled ? <Badge tone="green">On</Badge> : <Badge tone={data.mfa.required ? 'red' : 'gray'}>{data.mfa.required ? 'Required' : 'Off'}</Badge>}>
          <div style={{ display: 'grid', gap: 12 }}>
            {data.mfa.enabled ? (
              <>
                <p style={{ margin: 0 }}>Recovery codes left: <strong data-testid="recovery-left">{data.mfa.recoveryCodesLeft}</strong> of 10.{data.mfa.recoveryCodesLeft <= 3 && ' Generate new codes soon.'}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <Button icon={<Smartphone size={15} aria-hidden />} onClick={startEnroll} busy={busy === 'enroll'}>Move to a new phone</Button>
                  <Button icon={<KeyRound size={15} aria-hidden />} onClick={regenerate} busy={busy === 'codes'}>Generate new recovery codes</Button>
                  {!data.mfa.required && <Button variant="danger" onClick={() => setConfirmDisable(true)}>Turn off</Button>}
                </div>
              </>
            ) : (
              <>
                <p style={{ margin: 0 }}>{data.mfa.required ? 'Your role requires two-step verification.' : 'Recommended for every account.'}</p>
                <div><Button variant="primary" icon={<ShieldCheck size={15} aria-hidden />} onClick={startEnroll} busy={busy === 'enroll'}>Set up Google Authenticator</Button></div>
              </>
            )}
            {enroll && (
              <div style={{ display: 'grid', gap: 12, paddingTop: 8, borderTop: '1px solid var(--a-border)' }}>
                <p style={{ margin: 0 }}>Scan the QR code with Google Authenticator, then enter the code it shows. {data.mfa.enabled && 'Your old phone stops working once you confirm.'}</p>
                <EnrollmentCode enrollment={enroll} />
                <form style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); void confirmEnroll(); }}>
                  <Field label="6-digit code">{(p) => <TextInput {...p} id="account-enroll-code" inputMode="numeric" autoComplete="one-time-code" value={enrollCode} onChange={(e) => setEnrollCode(e.target.value)} style={{ width: 160 }} />}</Field>
                  <Button type="submit" variant="primary" busy={busy === 'enroll-confirm'} disabled={!/^\d{6}$/.test(enrollCode.trim())}>Confirm</Button>
                  <Button onClick={() => setEnroll(null)}>Cancel</Button>
                </form>
              </div>
            )}
          </div>
        </Card>

        <Card title="Password" subtitle="At least 15 characters. Changing it signs out your other sessions.">
          <form style={{ display: 'grid', gap: 12, maxWidth: 420 }} onSubmit={(e) => { e.preventDefault(); void changePassword(); }}>
            {pwError && <Notice tone="error">{pwError}</Notice>}
            <input type="email" autoComplete="username" value={data.user.email} readOnly hidden />
            <Field label="Current password">{(p) => <TextInput {...p} id="current-password" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />}</Field>
            <Field label="New password" hint="Use a passphrase of several unrelated words. Up to 128 characters.">{(p) => <TextInput {...p} id="new-password" type="password" autoComplete="new-password" maxLength={512} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />}</Field>
            <Field label="Confirm new password">{(p) => <TextInput {...p} id="confirm-password" type="password" autoComplete="new-password" maxLength={512} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />}</Field>
            <div><Button type="submit" variant="primary" busy={busy === 'password'} disabled={!pw.current || !pw.next || !pw.confirm}>Change password</Button></div>
          </form>
        </Card>

        <Card title="Signed-in sessions" subtitle="Sessions end after 8 hours, or 30 minutes without activity." actions={data.sessions.length > 1 ? <Button size="sm" icon={<LogOut size={14} aria-hidden />} onClick={signOutOthers} busy={busy === 'others'}>Sign out other sessions</Button> : undefined} flush>
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead><tr><th>Device</th><th>Signed in</th><th>Last active</th><th>Network</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {data.sessions.map((session) => (
                  <tr key={session.id}>
                    <td><MonitorSmartphone size={14} aria-hidden /> {session.agent} {session.id === data.currentSessionId && <Badge tone="green">This device</Badge>}</td>
                    <td title={formatDateTime(session.created_at)}>{relativeTime(session.created_at)}</td>
                    <td title={formatDateTime(session.last_seen_at)}>{relativeTime(session.last_seen_at)}</td>
                    <td>{session.ip_masked}</td>
                    <td className={ui.rowActions}><Button size="sm" onClick={() => revoke(session.id)} busy={busy === `revoke-${session.id}`}>{session.id === data.currentSessionId ? 'Sign out' : 'Revoke'}</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Modal open={codes !== null} title="Your new recovery codes" onClose={() => setCodes(null)} footer={<Button variant="primary" onClick={() => setCodes(null)} data-autofocus>I have stored them</Button>}>
        <p style={{ marginTop: 0 }}>Each code signs you in once if you lose your phone. They are shown only now; earlier codes no longer work.</p>
        {codes && <RecoveryCodes codes={codes} />}
      </Modal>
      <Modal open={confirmDisable} title="Turn off two-step verification?" onClose={() => setConfirmDisable(false)} footer={<><Button onClick={() => setConfirmDisable(false)}>Keep it on</Button><Button variant="danger" onClick={disable} busy={busy === 'disable'}>Turn off</Button></>}>
        <p style={{ margin: 0 }}>Your account will be protected by your password alone, and your recovery codes will stop working.</p>
      </Modal>
      {dialog}
    </>
  );
}
