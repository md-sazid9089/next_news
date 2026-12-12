'use client';

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useAdmin } from '../../components/shell/AdminContext';
import { Button, Field, Modal, Notice, TextInput } from '../../components/ui';

export interface StaffResponse {
  ok?: boolean;
  error?: string;
  problem?: string;
  retryAfterSeconds?: number;
  [key: string]: unknown;
}

export const PASSWORD_PROBLEMS: Record<string, string> = {
  'too-short': 'Use at least 15 characters. A few unrelated words make a strong, memorable passphrase.',
  'too-long': 'Use at most 128 characters.',
  common: 'That password is too common. Choose something less predictable.',
  personal: 'Do not base the password on your name, email address or the newsroom’s name.',
  breached: 'That password has appeared in a known data breach. Choose a different one.',
  repetitive: 'That password is too repetitive. Choose something less predictable.',
};

export const ERRORS: Record<string, string> = {
  'invalid-credentials': 'That password or code was not accepted.',
  'weak-password': 'Choose a stronger password.',
  'last-super-admin': 'This is the last active Super Admin. Promote another Super Admin first.',
  'last-key': 'This is the only active Staff Access Key. Rotate it instead, or create another key first.',
  'cannot-change-self': 'You cannot do that to your own account here.',
  'already-invited': 'That person already has a pending invitation. Resend it from the staff list.',
  'already-exists': 'An account with that email address already exists.',
  'reason-required': 'Give a short reason; it is kept in the audit log.',
  'mfa-mandatory-for-role': 'Two-step verification is mandatory for Editors and Super Admins.',
  'mfa-required': 'Two-step verification is required for your account and cannot be turned off.',
  'mfa-not-enabled': 'Two-step verification is not set up.',
  'invalid-code': 'That code was not accepted. Wait for the next code and try again.',
  'enrollment-expired': 'The setup code expired. Start the setup again.',
  'not-invited': 'That invitation is no longer pending.',
  'not-active': 'That account is not active.',
  'not-suspended': 'That account is not suspended.',
  archived: 'That account is archived.',
  locked: 'Too many attempts. Wait a few minutes and try again.',
  forbidden: 'Your role does not allow that action.',
  'session-expired': 'Your session has ended. Sign in again.',
  'invalid-request': 'Check the form and try again.',
  'not-found': 'That item no longer exists. Refresh the list.',
  unavailable: 'The security service is temporarily unavailable. Try again shortly.',
};

export function describeError(res: StaffResponse): string {
  if (res.error === 'weak-password' && res.problem) return PASSWORD_PROBLEMS[res.problem] ?? ERRORS['weak-password']!;
  return ERRORS[res.error ?? ''] ?? 'The request could not be completed.';
}

/**
 * Calls the account / staff APIs. Sensitive actions answer `reauth-required` when the session has not confirmed the
 * password (and authenticator code) in the last five minutes; this hook then asks for them and retries once.
 */
export function useStaffCall() {
  const { href, principal, setSessionExpired } = useAdmin();
  const [prompt, setPrompt] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const request = useCallback(async (path: string, body?: unknown): Promise<{ status: number; data: StaffResponse }> => {
    const res = await fetch(href(path), {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => ({ error: 'unavailable' }))) as StaffResponse;
    if (res.status === 401 && data.error === 'session-expired') setSessionExpired();
    return { status: res.status, data };
  }, [href, setSessionExpired]);

  const call = useCallback(async (path: string, body?: unknown): Promise<{ status: number; data: StaffResponse }> => {
    const first = await request(path, body);
    if (first.data.error !== 'reauth-required') return first;
    const confirmed = await new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setPrompt(true);
    });
    if (!confirmed) return first;
    return request(path, body);
  }, [request]);

  const dialog: ReactNode = (
    <ReauthDialog
      open={prompt}
      mfaEnabled={principal.mfaEnabled}
      submit={async (password, code, recovery) => {
        const { status, data } = await request('/api/auth/reauth', { password, code, method: recovery ? 'recovery' : 'totp' });
        return status === 200 ? null : describeError(data);
      }}
      close={(ok) => {
        setPrompt(false);
        resolver.current?.(ok);
        resolver.current = null;
      }}
    />
  );

  return { call, request, dialog };
}

function ReauthDialog({ open, mfaEnabled, submit, close }: { open: boolean; mfaEnabled: boolean; submit: (password: string, code: string, recovery: boolean) => Promise<string | null>; close: (ok: boolean) => void }) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finish = (ok: boolean) => {
    setPassword('');
    setCode('');
    setError(null);
    close(ok);
  };
  const confirm = async () => {
    setBusy(true);
    const problem = await submit(password, code, recovery).catch(() => ERRORS.unavailable!);
    setBusy(false);
    if (problem) {
      setError(problem);
      setCode('');
      return;
    }
    finish(true);
  };
  return (
    <Modal
      open={open}
      title="Confirm it’s you"
      onClose={() => finish(false)}
      dismissable={!busy}
      footer={
        <>
          <Button onClick={() => finish(false)} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={confirm} busy={busy} disabled={!password || (mfaEnabled && !code)}>Confirm</Button>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); void confirm(); }} style={{ display: 'grid', gap: 12 }}>
        <p style={{ margin: 0, color: 'var(--a-text-2)' }}>Sensitive changes need your password{mfaEnabled ? ' and an authenticator code' : ''} again. You will not be asked again for five minutes.</p>
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Password">{(p) => <TextInput {...p} id="reauth-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-autofocus />}</Field>
        {mfaEnabled && (
          <Field label={recovery ? 'Recovery code' : 'Authenticator code'} hint={<button type="button" onClick={() => setRecovery((v) => !v)} style={{ border: 0, background: 'none', padding: 0, color: 'var(--a-navy-600)', textDecoration: 'underline', cursor: 'pointer' }}>{recovery ? 'Use the authenticator app' : 'Use a recovery code'}</button>}>
            {(p) => <TextInput {...p} id="reauth-code" inputMode={recovery ? 'text' : 'numeric'} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />}
          </Field>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
