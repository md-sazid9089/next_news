'use client';

import { ArrowLeft, Copy, Download, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Notice } from '../components/ui';
import { brand } from '@/config/brand';
import styles from './login.module.css';

interface AuthResponse {
  ok?: boolean;
  error?: string;
  remainingAttempts?: number;
  retryAfterSeconds?: number;
  expiresInSeconds?: number;
  redirect?: string;
  next?: 'password' | 'mfa' | 'enroll' | 'done' | 'super-key';
  problem?: string;
  qrSvg?: string;
  secret?: string;
  email?: string;
  recoveryCodes?: string[];
}

/** The console page to return to after signing in again (same private path only), or the given fallback. */
function returnTo(basePath: string, fallback?: string): string {
  const next = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('next');
  const safe = next && next.startsWith(`${basePath}/`) && !next.startsWith(`${basePath}/api/`) && !/\/\/|\\/.test(next);
  return safe ? next : (fallback ?? `${basePath}/dashboard`);
}

const REASONS = {
  expired: 'Your session expired. Sign in again to continue.',
  idle: 'You were signed out. Sign in again to continue.',
  'signed-out': 'You have been signed out.',
  signin: 'Sign in to open the newsroom console.',
} as const;

type Reason = keyof typeof REASONS;

async function post(url: string, body: unknown = {}): Promise<{ status: number; body: AuthResponse }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    cache: 'no-store',
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as AuthResponse };
}

const minutes = (seconds?: number) => Math.max(1, Math.ceil((seconds ?? 900) / 60));

export function LoginScreen(props: { basePath: string; mode: 'staff' | 'legacy'; configured: boolean; devMock: boolean; legacyAvailable: boolean; reason?: Reason }) {
  return (
    <div className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.brandSide}>
          <p className={styles.wordmark}>
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset with fixed intrinsic size. */}
            <img className={styles.logo} src={brand.logo.wordmarkLight} alt="The Next News" width={1200} height={235} />
          </p>
          <p className={styles.brandTag}>Newsroom Console</p>
          <ul className={styles.points}>
            {props.mode === 'staff' ? (
              <>
                <li><KeyRound size={16} aria-hidden /> Staff Access Key, then your own account</li>
                <li><Smartphone size={16} aria-hidden /> Google Authenticator for editors and admins</li>
                <li><Lock size={16} aria-hidden /> Stay signed in for up to 48 hours</li>
              </>
            ) : (
              <>
                <li><ShieldCheck size={16} aria-hidden /> Two-step, server-verified sign-in</li>
                <li><Lock size={16} aria-hidden /> Keys never stored in the browser</li>
                <li><KeyRound size={16} aria-hidden /> Sessions end after 8 hours</li>
              </>
            )}
          </ul>
        </div>
        {props.mode === 'staff' ? <StaffLogin {...props} /> : <LegacyLogin {...props} />}
      </div>
    </div>
  );
}

// ─── Staff sign-in ────────────────────────────────────────────────────────────

type StaffStep = 'key' | 'password' | 'forgot' | 'forgot-sent' | 'mfa' | 'enroll' | 'codes';

function staffError(res: AuthResponse): string {
  switch (res.error) {
    case 'invalid-key':
      return 'That Staff Access Key was not accepted.';
    case 'invalid-credentials':
      return res.remainingAttempts === 0
        ? 'Email or password is incorrect. Enter the Staff Access Key again to continue.'
        : `Email or password is incorrect.${res.remainingAttempts !== undefined ? ` ${res.remainingAttempts} attempt${res.remainingAttempts === 1 ? '' : 's'} left with this key entry.` : ''}`;
    case 'invalid-code':
      return `That code was not accepted.${res.remainingAttempts !== undefined ? ` ${res.remainingAttempts} attempt${res.remainingAttempts === 1 ? '' : 's'} left.` : ''} Codes can only be used once; wait for the next one if you just used it.`;
    case 'locked':
      return `Too many attempts. Try again in ${minutes(res.retryAfterSeconds)} minutes.`;
    case 'gate-required':
      return 'The Staff Access Key step expired. Enter the key again.';
    case 'challenge-expired':
      return 'This sign-in took too long or had too many attempts. Start again.';
    case 'enrollment-expired':
      return 'The setup code expired. Scan the new QR code below.';
    case 'invalid-request':
      return 'Fill in every field.';
    default:
      return 'The request could not be completed. Check your connection and try again.';
  }
}

function StaffLogin({ basePath, reason, legacyAvailable }: { basePath: string; reason?: Reason; legacyAvailable: boolean }) {
  const api = (action: string) => `${basePath}/api/auth/${action}`;
  const [step, setStep] = useState<StaffStep>('key');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [enrollment, setEnrollment] = useState<{ qrSvg: string; secret: string; email: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [stored, setStored] = useState(false);
  const [redirect, setRedirect] = useState(`${basePath}/dashboard`);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) {
        setDeadline(null);
        setPassword('');
        setStep('key');
        setError('The Staff Access Key step expired. Enter the key again.');
      }
    }, 1000);
    return () => clearInterval(t);
  }, [deadline]);

  const restart = (message?: string) => {
    setStep('key');
    setDeadline(null);
    setPassword('');
    setCode('');
    setUseRecovery(false);
    setEnrollment(null);
    setError(message ?? null);
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch {
      setError(staffError({}));
    } finally {
      setBusy(false);
    }
  };

  const loadEnrollment = async () => {
    const res = await post(api('enroll-start'));
    if (res.status !== 200 || !res.body.qrSvg) {
      if (res.body.error === 'challenge-expired') restart(staffError(res.body));
      else setError(staffError(res.body));
      return;
    }
    setEnrollment({ qrSvg: res.body.qrSvg, secret: res.body.secret ?? '', email: res.body.email ?? '' });
  };

  const submitKey = (e: FormEvent) => {
    e.preventDefault();
    if (!key.trim()) return setError('Enter the Staff Access Key.');
    void run(async () => {
      const res = await post(api('gate'), { key });
      setKey('');
      if (res.status !== 200) return setError(staffError(res.body));
      setDeadline(Date.now() + (res.body.expiresInSeconds ?? 300) * 1000);
      setNow(Date.now());
        setStep('password');
    });
  };

  const submitPassword = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return setError('Enter your email address and password.');
    void run(async () => {
      const res = await post(api('signin'), { email, password });
      if (res.status !== 200) {
        setPassword('');
        if (res.body.error === 'gate-required' || res.body.remainingAttempts === 0) return restart(staffError(res.body));
        return setError(staffError(res.body));
      }
      setPassword('');
      setDeadline(null);
      if (res.body.next === 'done') return window.location.assign(returnTo(basePath, res.body.redirect));
      if (res.body.next === 'mfa') return setStep('mfa');
      setStep('enroll');
      await loadEnrollment();
    });
  };

  const submitMfa = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return setError(useRecovery ? 'Enter one of your recovery codes.' : 'Enter the 6-digit code from Google Authenticator.');
    void run(async () => {
      const res = await post(api('mfa'), { code, method: useRecovery ? 'recovery' : 'totp' });
      setCode('');
      if (res.status !== 200) {
        if (res.body.error === 'challenge-expired') return restart(staffError(res.body));
        return setError(staffError(res.body));
      }
      window.location.assign(returnTo(basePath, res.body.redirect));
    });
  };

  const submitEnroll = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.replace(/\s/g, ''))) return setError('Enter the 6-digit code your authenticator app shows.');
    void run(async () => {
      const res = await post(api('enroll-confirm'), { code });
      setCode('');
      if (res.status !== 200) {
        if (res.body.error === 'challenge-expired') return restart(staffError(res.body));
        if (res.body.error === 'enrollment-expired') await loadEnrollment();
        return setError(staffError(res.body));
      }
      setCodes(res.body.recoveryCodes ?? []);
      setRedirect(returnTo(basePath, res.body.redirect));
      setStep('codes');
    });
  };

  const submitForgot = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return setError('Enter your email address.');
    void run(async () => {
      const res = await post(api('forgot'), { email });
      if (res.status !== 200) {
        if (res.body.error === 'gate-required') return restart(staffError(res.body));
        return setError(staffError(res.body));
      }
      setStep('forgot-sent');
    });
  };

  const secondsLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
  const stepIndex = { key: 0, password: 1, forgot: 1, 'forgot-sent': 1, mfa: 2, enroll: 2, codes: 2 }[step];
  const timer = deadline && (step === 'password' || step === 'forgot') && (
    <span className={styles.hint} aria-live="polite">
      This step expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
    </span>
  );

  return (
    <div className={styles.form}>
      <ol className={styles.steps} aria-label="Sign-in progress">
        {['Access key', 'Account', 'Verification'].map((label, index) => (
          <li key={label} className={index === stepIndex ? styles.stepActive : index < stepIndex ? styles.stepDone : ''} aria-current={index === stepIndex ? 'step' : undefined}>
            <span>{index + 1}</span> {label}
          </li>
        ))}
      </ol>

      {step === 'key' && (
        <StepForm onSubmit={submitKey} heading="Sign in" headingRef={headingRef} lead="Enter the Staff Access Key your newsroom administrator gave you.">
          {reason && !error && <Notice tone={reason === 'expired' || reason === 'idle' ? 'warning' : 'info'}>{REASONS[reason]}</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
          <SecretField id="staff-key" label="Staff Access Key" value={key} onChange={setKey} disabled={busy} autoComplete="off" icon={<KeyRound size={16} aria-hidden />} />
          <Button type="submit" variant="primary" busy={busy} className={styles.submit}>Continue</Button>
          {legacyAvailable && (
            <a className={styles.linkButton} href={`${basePath}?legacy=1`}>Use the shared keys (transition period)</a>
          )}
        </StepForm>
      )}

      {step === 'password' && (
        <StepForm onSubmit={submitPassword} heading="Your account" headingRef={headingRef} lead="Access key accepted. Sign in with your own email address and password.">
          {error && <Notice tone="error">{error}</Notice>}
          <div className={styles.field}>
            <label htmlFor="staff-email">Email address</label>
            <div className={styles.keyInput}>
              <Mail size={16} aria-hidden />
              <input id="staff-email" name="username" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="off" spellCheck={false} disabled={busy} maxLength={254} />
            </div>
          </div>
          <SecretField id="staff-password" label="Password" value={password} onChange={setPassword} disabled={busy} autoComplete="current-password" icon={<Lock size={16} aria-hidden />} maxLength={512} />
          {timer}
          <Button type="submit" variant="primary" busy={busy} className={styles.submit}>Sign in</Button>
          <div className={styles.row}>
            <button type="button" className={styles.linkButton} onClick={() => { setError(null); setStep('forgot'); }} disabled={busy}>Forgot password?</button>
            <button type="button" className={styles.linkButton} onClick={() => restart()} disabled={busy}>Start over</button>
          </div>
        </StepForm>
      )}

      {step === 'forgot' && (
        <StepForm onSubmit={submitForgot} heading="Reset your password" headingRef={headingRef} lead="Enter your newsroom email address. If it belongs to an active account, we will email a reset link that works once for 15 minutes.">
          {error && <Notice tone="error">{error}</Notice>}
          <div className={styles.field}>
            <label htmlFor="forgot-email">Email address</label>
            <div className={styles.keyInput}>
              <Mail size={16} aria-hidden />
              <input id="forgot-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="off" spellCheck={false} disabled={busy} maxLength={254} />
            </div>
          </div>
          {timer}
          <Button type="submit" variant="primary" busy={busy} className={styles.submit}>Send reset link</Button>
          <Button variant="ghost" size="sm" icon={<ArrowLeft size={14} aria-hidden />} onClick={() => { setError(null); setStep('password'); }} disabled={busy}>Back to sign in</Button>
        </StepForm>
      )}

      {step === 'forgot-sent' && (
        <div className={styles.stack}>
          <h1 className={styles.title} tabIndex={-1} ref={headingRef}>Check your email</h1>
          <Notice tone="info">If that address belongs to an active newsroom account, a reset link is on its way. It works once and expires in 15 minutes. You can open it on any device.</Notice>
          <p className={styles.lead}>Resetting your password does not change your authenticator or recovery codes.</p>
          <Button variant="primary" onClick={() => restart()} className={styles.submit}>Back to sign in</Button>
        </div>
      )}

      {step === 'mfa' && (
        <StepForm onSubmit={submitMfa} heading="Two-step verification" headingRef={headingRef} lead={useRecovery ? 'Enter one of your unused recovery codes. Each code works once.' : 'Open Google Authenticator and enter the 6-digit code for The Next News.'}>
          {error && <Notice tone="error">{error}</Notice>}
          <div className={styles.field}>
            <label htmlFor="mfa-code">{useRecovery ? 'Recovery code' : 'Authentication code'}</label>
            <div className={styles.keyInput}>
              <Smartphone size={16} aria-hidden />
              <input
                id="mfa-code"
                name={useRecovery ? 'recovery-code' : 'one-time-code'}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode={useRecovery ? 'text' : 'numeric'}
                autoComplete={useRecovery ? 'off' : 'one-time-code'}
                autoCapitalize="off"
                spellCheck={false}
                disabled={busy}
                maxLength={useRecovery ? 20 : 8}
                className={styles.codeInput}
              />
            </div>
          </div>
          <Button type="submit" variant="primary" busy={busy} className={styles.submit}>Verify</Button>
          <div className={styles.row}>
            <button type="button" className={styles.linkButton} onClick={() => { setUseRecovery((v) => !v); setCode(''); setError(null); }} disabled={busy}>
              {useRecovery ? 'Use the authenticator app instead' : 'Use a recovery code'}
            </button>
            <button type="button" className={styles.linkButton} onClick={() => restart()} disabled={busy}>Start over</button>
          </div>
        </StepForm>
      )}

      {step === 'enroll' && (
        <StepForm onSubmit={submitEnroll} heading="Set up Google Authenticator" headingRef={headingRef} lead="Your role requires two-step verification. Scan this QR code with Google Authenticator (or another authenticator app), then enter the 6-digit code it shows.">
          {error && <Notice tone="error">{error}</Notice>}
          {enrollment ? (
            <EnrollmentCode enrollment={enrollment} />
          ) : (
            <p className={styles.lead}>Preparing your setup code…</p>
          )}
          <div className={styles.field}>
            <label htmlFor="enroll-code">6-digit code</label>
            <div className={styles.keyInput}>
              <Smartphone size={16} aria-hidden />
              <input id="enroll-code" name="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" disabled={busy || !enrollment} maxLength={8} className={styles.codeInput} />
            </div>
          </div>
          <Button type="submit" variant="primary" busy={busy} disabled={!enrollment} className={styles.submit}>Turn on two-step verification</Button>
          <button type="button" className={styles.linkButton} onClick={() => restart()} disabled={busy}>Cancel and start over</button>
        </StepForm>
      )}

      {step === 'codes' && (
        <div className={styles.stack}>
          <h1 className={styles.title} tabIndex={-1} ref={headingRef}>Save your recovery codes</h1>
          <p className={styles.lead}>If you lose your phone, each of these codes lets you sign in once. They are shown only now: store them in your password manager or print them.</p>
          <RecoveryCodes codes={codes} />
          <label className={styles.check}>
            <input type="checkbox" checked={stored} onChange={(e) => setStored(e.target.checked)} /> I have stored these recovery codes somewhere safe
          </label>
          <Button variant="primary" disabled={!stored} onClick={() => window.location.assign(redirect)} className={styles.submit}>Continue to the newsroom</Button>
        </div>
      )}

      <p className={styles.footnote}>Restricted system. Attempts are logged and rate limited.</p>
    </div>
  );
}

function StepForm({ onSubmit, heading, lead, headingRef, children }: { onSubmit: (e: FormEvent) => void; heading: string; lead: string; headingRef: React.RefObject<HTMLHeadingElement | null>; children: ReactNode }) {
  return (
    <form className={styles.stack} onSubmit={onSubmit} noValidate>
      <h1 className={styles.title} tabIndex={-1} ref={headingRef}>{heading}</h1>
      <p className={styles.lead}>{lead}</p>
      {children}
    </form>
  );
}

function SecretField(props: { id: string; label: string; value: string; onChange: (v: string) => void; disabled: boolean; autoComplete: string; icon: ReactNode; maxLength?: number }) {
  const [reveal, setReveal] = useState(false);
  return (
    <div className={styles.field}>
      <label htmlFor={props.id}>{props.label}</label>
      <div className={styles.keyInput}>
        {props.icon}
        <input
          id={props.id}
          name={props.id}
          type={reveal ? 'text' : 'password'}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          autoComplete={props.autoComplete}
          autoCapitalize="off"
          spellCheck={false}
          disabled={props.disabled}
          maxLength={props.maxLength ?? 100}
        />
        <button type="button" onClick={() => setReveal((v) => !v)} aria-label={reveal ? `Hide ${props.label}` : `Show ${props.label}`} aria-pressed={reveal}>
          {reveal ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
        </button>
      </div>
    </div>
  );
}

/** QR code (an SVG generated on the server by the qrcode library from the otpauth URI) plus the manual-entry key. */
export function EnrollmentCode({ enrollment }: { enrollment: { qrSvg: string; secret: string; email: string } }) {
  return (
    <div className={styles.enroll}>
      <div className={styles.qr} role="img" aria-label="QR code for Google Authenticator" dangerouslySetInnerHTML={{ __html: enrollment.qrSvg }} />
      <div className={styles.manual}>
        <p>Can’t scan? In the app choose “Enter a setup key” and type:</p>
        <code data-testid="totp-secret">{enrollment.secret}</code>
        <p>Account: {enrollment.email} · Issuer: The Next News · Time-based</p>
      </div>
    </div>
  );
}

export function RecoveryCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  const text = `The Next News newsroom recovery codes\nEach code works once.\n\n${codes.join('\n')}\n`;
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'the-next-news-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className={styles.codesBox}>
      <ol className={styles.codes} data-testid="recovery-codes">
        {codes.map((c) => (
          <li key={c}><code>{c}</code></li>
        ))}
      </ol>
      <div className={styles.row}>
        <Button size="sm" icon={<Copy size={14} aria-hidden />} onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</Button>
        <Button size="sm" icon={<Download size={14} aria-hidden />} onClick={download}>Download</Button>
      </div>
    </div>
  );
}

// ─── Legacy shared-key sign-in (until STAFF_AUTH_MODE=staff) ───────────────────

type Step = 'access' | 'super';

function legacyError(res: AuthResponse, step: Step): string {
  switch (res.error) {
    case 'invalid-key':
      return `That ${step === 'access' ? 'Admin Access Key' : 'Super Admin Key'} was not accepted.${res.remainingAttempts !== undefined ? ` ${res.remainingAttempts} attempt${res.remainingAttempts === 1 ? '' : 's'} left before a temporary lock.` : ''}`;
    case 'locked':
      return `Too many failed attempts. Try again in ${minutes(res.retryAfterSeconds)} minutes.`;
    case 'step-required':
      return 'The first verification step expired. Enter the Admin Access Key again.';
    case 'not-configured':
      return 'Sign-in is not configured on this server. Ask the system owner to set the admin key hashes and session secret.';
    default:
      return 'The request could not be completed. Check your connection and try again.';
  }
}

function LegacyLogin({ basePath, configured, devMock, reason }: { basePath: string; configured: boolean; devMock: boolean; reason?: Reason }) {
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
      const { status, body } = await post(`${basePath}/api/auth/${step === 'access' ? 'access-key' : 'super-key'}`, { key });
      setKey('');
      if (status !== 200) {
        if (body.error === 'step-required') {
          setStep('access');
          setStepDeadline(null);
        }
        setError(legacyError(body, step));
        return;
      }
      if (step === 'access') {
        setStep('super');
        setStepDeadline(Date.now() + (body.expiresInSeconds ?? 300) * 1000);
        setNow(Date.now());
        setReveal(false);
        return;
      }
      window.location.assign(returnTo(basePath, body.redirect));
    } catch {
      setError(legacyError({}, step));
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
        {step === 'access' ? 'Enter the Admin Access Key to continue.' : 'Access key verified. Enter the Super Admin Key to open the console.'}
      </p>

      {reason && !error && <Notice tone={reason === 'expired' || reason === 'idle' ? 'warning' : 'info'}>{REASONS[reason]}</Notice>}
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
  );
}
