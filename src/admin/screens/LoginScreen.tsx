'use client';

import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Notice } from '../components/ui';
import styles from './login.module.css';

type Step = 'access' | 'super';

interface AuthResponse {
  ok?: boolean;
  error?: 'invalid-key' | 'locked' | 'not-configured' | 'step-required' | 'invalid-request' | 'forbidden' | 'not-found';
  remainingAttempts?: number;
  retryAfterSeconds?: number;
  expiresInSeconds?: number;
  redirect?: string;
}

const REASONS = {
  expired: 'Your session expired. Sign in again to continue.',
  'signed-out': 'You have been signed out.',
  signin: 'Sign in to open the newsroom console.',
} as const;

function errorMessage(res: AuthResponse, step: Step): string {
  switch (res.error) {
    case 'invalid-key':
      return `That ${step === 'access' ? 'Admin Access Key' : 'Super Admin Key'} was not accepted.${res.remainingAttempts !== undefined ? ` ${res.remainingAttempts} attempt${res.remainingAttempts === 1 ? '' : 's'} left before a temporary lock.` : ''}`;
    case 'locked':
      return `Too many failed attempts. Try again in ${Math.ceil((res.retryAfterSeconds ?? 900) / 60)} minutes.`;
    case 'step-required':
      return 'The first verification step expired. Enter the Admin Access Key again.';
    case 'not-configured':
      return 'Sign-in is not configured on this server. Ask the system owner to set the admin key hashes and session secret.';
    default:
      return 'The request could not be completed. Check your connection and try again.';
  }
}

export function LoginScreen({ basePath, configured, devMock, reason }: { basePath: string; configured: boolean; devMock: boolean; reason?: keyof typeof REASONS }) {
  const [step, setStep] = useState<Step>('access');
  const [key, setKey] = useState('');
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stepDeadline, setStepDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, [step]);
  useEffect(() => {
    if (!stepDeadline) return;
    const t = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= stepDeadline) {
        setStep('access');
        setStepDeadline(null);
        setKey('');
        setError('The verification window closed. Enter the Admin Access Key again.');
      }
    }, 1000);
    return () => clearInterval(t);
  }, [stepDeadline]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!key.trim()) {
      setError(`Enter the ${step === 'access' ? 'Admin Access Key' : 'Super Admin Key'}.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${basePath}/api/auth/${step === 'access' ? 'access-key' : 'super-key'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ key }),
      });
      const body = (await res.json().catch(() => ({}))) as AuthResponse;
      setKey('');
      if (!res.ok) {
        if (body.error === 'step-required') {
          setStep('access');
          setStepDeadline(null);
        }
        setError(errorMessage(body, step));
        return;
      }
      if (step === 'access') {
        setStep('super');
        setStepDeadline(Date.now() + (body.expiresInSeconds ?? 300) * 1000);
        setNow(Date.now());
        setReveal(false);
        return;
      }
      window.location.assign(body.redirect ?? `${basePath}/dashboard`);
    } catch {
      setError(errorMessage({}, step));
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    setStep('access');
    setStepDeadline(null);
    setKey('');
    setError(null);
  };

  const secondsLeft = stepDeadline ? Math.max(0, Math.ceil((stepDeadline - now) / 1000)) : 0;
  const label = step === 'access' ? 'Admin Access Key' : 'Super Admin Key';

  return (
    <div className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.brandSide}>
          <p className={styles.wordmark}>The Next News</p>
          <p className={styles.brandTag}>Newsroom Console</p>
          <ul className={styles.points}>
            <li><ShieldCheck size={16} aria-hidden /> Two-step, server-verified sign-in</li>
            <li><Lock size={16} aria-hidden /> Keys never stored in the browser</li>
            <li><KeyRound size={16} aria-hidden /> Sessions end after 8 hours</li>
          </ul>
        </div>
        <form className={styles.form} onSubmit={submit} noValidate aria-describedby="login-progress">
          <ol className={styles.steps} id="login-progress" aria-label="Sign-in progress">
            <li className={step === 'access' ? styles.stepActive : styles.stepDone} aria-current={step === 'access' ? 'step' : undefined}>
              <span>1</span> Access key
            </li>
            <li className={step === 'super' ? styles.stepActive : ''} aria-current={step === 'super' ? 'step' : undefined}>
              <span>2</span> Super Admin key
            </li>
          </ol>
          <h1 className={styles.title}>{step === 'access' ? 'Sign in' : 'Confirm Super Admin access'}</h1>
          <p className={styles.lead}>
            {step === 'access'
              ? 'Enter the Admin Access Key to continue.'
              : 'Access key verified. Enter the Super Admin Key to open the console.'}
          </p>

          {reason && !error && <Notice tone={reason === 'expired' ? 'warning' : 'info'}>{REASONS[reason]}</Notice>}
          {!configured && <Notice tone="error">Sign-in is disabled because this server has no admin credentials configured.</Notice>}
          {devMock && <Notice tone="warning">Development mock sign-in is active. Do not use in production.</Notice>}
          {error && <Notice tone="error">{error}</Notice>}

          <div className={styles.field}>
            <label htmlFor="admin-key">{label}</label>
            <div className={styles.keyInput}>
              <KeyRound size={16} aria-hidden />
              <input
                ref={inputRef}
                id="admin-key"
                name={step === 'access' ? 'access-key' : 'super-key'}
                type={reveal ? 'text' : 'password'}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={busy || !configured}
                aria-invalid={error ? true : undefined}
                maxLength={512}
              />
              <button type="button" onClick={() => setReveal((v) => !v)} aria-label={reveal ? `Hide ${label}` : `Show ${label}`} aria-pressed={reveal}>
                {reveal ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
              </button>
            </div>
            {step === 'super' && (
              <span className={styles.hint} aria-live="polite">
                Step 2 expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
              </span>
            )}
          </div>

          <Button type="submit" variant="primary" busy={busy} disabled={!configured} className={styles.submit}>
            {step === 'access' ? 'Verify access key' : 'Open console'}
          </Button>
          {step === 'super' && (
            <Button variant="ghost" size="sm" icon={<ArrowLeft size={14} aria-hidden />} onClick={restart} disabled={busy}>
              Start over
            </Button>
          )}
          <p className={styles.footnote}>Restricted system. Attempts are logged and rate limited.</p>
        </form>
      </div>
    </div>
  );
}
