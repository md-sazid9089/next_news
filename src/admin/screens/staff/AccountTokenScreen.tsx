'use client';

import { Copy, Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Notice } from '../../components/ui';
import { ROLE_LABELS, type Role } from '@/staff/rbac';
import styles from '../login.module.css';
import { PASSWORD_PROBLEMS } from './useStaffCall';

type Phase = 'loading' | 'invalid' | 'form' | 'done';

interface InviteDetails {
  email: string;
  name: string;
  role: Role;
  bootstrap: boolean;
}

async function post(action: string, body: unknown) {
  const res = await fetch(`/api/staff-account/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

function problemText(body: Record<string, unknown>): string {
  if (body.error === 'weak-password') return PASSWORD_PROBLEMS[String(body.problem)] ?? 'Choose a stronger password.';
  if (body.error === 'invalid-link') return 'This link is no longer valid. It may have expired or already been used.';
  if (body.error === 'invalid-key') return 'That Staff Access Key was not accepted. Ask your administrator for the current key.';
  if (body.error === 'locked') return 'Too many attempts from this network. Wait a few minutes and try again.';
  return 'The request could not be completed. Check your connection and try again.';
}

/**
 * Password reset and invitation acceptance. The token arrives in the URL fragment (never sent to a server or in a
 * Referer header), is removed from the address bar at once, and is only redeemed by an explicit form submission, so an
 * email security scanner that opens the link cannot use it up.
 */
export function AccountTokenScreen({ kind }: { kind: 'reset' | 'invite' }) {
  const [token, setToken] = useState('');
  const [phase, setPhase] = useState<Phase>('loading');
  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [staffKey, setStaffKey] = useState('');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [stored, setStored] = useState(false);

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
    let cancelled = false;
    const check = async () => {
      if (!fragment) return setPhase('invalid');
      setToken(fragment);
      const res = await post(kind === 'reset' ? 'reset-check' : 'invite-info', { token: fragment }).catch(() => null);
      if (cancelled) return;
      if (!res || res.status !== 200 || res.body.valid !== true) return setPhase('invalid');
      if (kind === 'invite') setInvite(res.body as unknown as InviteDetails);
      setPhase('form');
    };
    void check();
    return () => {
      cancelled = true;
    };
  }, [kind]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) return setError('The passwords do not match.');
    if ([...password].length < 15) return setError(PASSWORD_PROBLEMS['too-short']!);
    if (kind === 'invite' && invite && !invite.bootstrap && !staffKey.trim()) return setError('Enter the Staff Access Key your administrator gave you.');
    setBusy(true);
    try {
      const res = kind === 'reset' ? await post('reset', { token, password }) : await post('invite-accept', { token, password, staffKey });
      if (res.status !== 200) {
        if (res.body.error === 'invalid-link') setPhase('invalid');
        return setError(problemText(res.body));
      }
      setPassword('');
      setConfirm('');
      setStaffKey('');
      if (typeof res.body.staffKey === 'string') setNewKey(res.body.staffKey);
      setPhase('done');
    } catch {
      setError(problemText({}));
    } finally {
      setBusy(false);
    }
  };

  const title = kind === 'reset' ? 'Choose a new password' : invite?.bootstrap ? 'Activate the owner account' : 'Join the newsroom';

  return (
    <div className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.brandSide}>
          <p className={styles.wordmark}>The Next News</p>
          <p className={styles.brandTag}>Newsroom account</p>
          <ul className={styles.points}>
            <li><Lock size={16} aria-hidden /> At least 15 characters; passphrases welcome</li>
            <li><KeyRound size={16} aria-hidden /> Links work once and expire</li>
          </ul>
        </div>
        <div className={styles.form}>
          {phase === 'loading' && <p className={styles.lead}>Checking your link…</p>}

          {phase === 'invalid' && (
            <div className={styles.stack}>
              <h1 className={styles.title}>This link can’t be used</h1>
              <Notice tone="error">{problemText({ error: 'invalid-link' })}</Notice>
              <p className={styles.lead}>
                {kind === 'reset'
                  ? 'Request a new reset link from the newsroom sign-in page, or ask a Super Admin to send you one.'
                  : 'Ask the person who invited you to send a new invitation.'}
              </p>
            </div>
          )}

          {phase === 'form' && (
            <form className={styles.stack} onSubmit={submit} noValidate>
              <h1 className={styles.title}>{title}</h1>
              {kind === 'invite' && invite && (
                <p className={styles.lead}>
                  {invite.name}, you are joining as <strong>{ROLE_LABELS[invite.role]}</strong> with the email address <strong>{invite.email}</strong>.
                </p>
              )}
              {kind === 'reset' && <p className={styles.lead}>Your authenticator app and recovery codes stay the same. All signed-in sessions will be signed out.</p>}
              {error && <Notice tone="error">{error}</Notice>}
              {kind === 'invite' && invite && <input type="email" name="username" autoComplete="username" value={invite.email} readOnly hidden />}
              <PasswordInput id="new-password" label="New password" value={password} onChange={setPassword} reveal={reveal} setReveal={setReveal} disabled={busy} />
              <PasswordInput id="confirm-password" label="Confirm password" value={confirm} onChange={setConfirm} reveal={reveal} setReveal={setReveal} disabled={busy} />
              <span className={styles.hint}>Use 15 to 128 characters. Several unrelated words make a strong, memorable passphrase. Common or breached passwords are rejected.</span>
              {kind === 'invite' && invite && !invite.bootstrap && (
                <div className={styles.field}>
                  <label htmlFor="invite-staff-key">Staff Access Key</label>
                  <div className={styles.keyInput}>
                    <KeyRound size={16} aria-hidden />
                    <input id="invite-staff-key" type="password" value={staffKey} onChange={(e) => setStaffKey(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={busy} maxLength={100} />
                  </div>
                  <span className={styles.hint}>Your administrator shares this separately; it is never in the invitation email.</span>
                </div>
              )}
              <Button type="submit" variant="primary" busy={busy} className={styles.submit}>{kind === 'reset' ? 'Save new password' : 'Create my account'}</Button>
            </form>
          )}

          {phase === 'done' && (
            <div className={styles.stack}>
              <h1 className={styles.title}>{kind === 'reset' ? 'Password updated' : 'Account ready'}</h1>
              {newKey ? (
                <>
                  <p className={styles.lead}>This is the first Staff Access Key. It is shown only now: store it in your password manager. You will enter it, then your email and password, at the newsroom’s private sign-in address. You will set up Google Authenticator on your first sign-in.</p>
                  <code data-testid="bootstrap-access-key" className={styles.secret}>{newKey}</code>
                  <div className={styles.row}>
                    <Button size="sm" icon={<Copy size={14} aria-hidden />} onClick={() => void navigator.clipboard?.writeText(newKey)}>Copy</Button>
                  </div>
                  <label className={styles.check}>
                    <input type="checkbox" checked={stored} onChange={(e) => setStored(e.target.checked)} /> I have stored the Staff Access Key safely
                  </label>
                  {stored && <Notice tone="success">You can close this page and sign in through the private newsroom address.</Notice>}
                </>
              ) : (
                <Notice tone="success">
                  {kind === 'reset'
                    ? 'Your password was changed and every session was signed out. Sign in again through the newsroom’s private sign-in address.'
                    : 'Your account is ready. Sign in through the newsroom’s private sign-in address with the Staff Access Key, your email and your new password.'}
                </Notice>
              )}
            </div>
          )}
          <p className={styles.footnote}>The Next News will never ask for your password, authenticator codes or recovery codes by email.</p>
        </div>
      </div>
    </div>
  );
}

function PasswordInput({ id, label, value, onChange, reveal, setReveal, disabled }: { id: string; label: string; value: string; onChange: (v: string) => void; reveal: boolean; setReveal: (fn: (v: boolean) => boolean) => void; disabled: boolean }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.keyInput}>
        <Lock size={16} aria-hidden />
        <input id={id} type={reveal ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="new-password" disabled={disabled} maxLength={512} />
        <button type="button" onClick={() => setReveal((v) => !v)} aria-label={reveal ? 'Hide passwords' : 'Show passwords'} aria-pressed={reveal}>
          {reveal ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
        </button>
      </div>
    </div>
  );
}
