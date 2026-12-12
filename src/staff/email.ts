/**
 * Transactional security email. Transports:
 *  - resend:   Resend REST API from verified auth.nextnews.online senders, with an Idempotency-Key and bounded retries.
 *              Open and click tracking stay disabled on the sending domain, so links are never rewritten.
 *  - test:     preview only; messages go to staff_auth.email_outbox for automated tests and nothing leaves the system.
 *  - disabled: nothing is sent (and the attempt is audited).
 * Outside production, Resend delivery is limited to EMAIL_ALLOWED_RECIPIENTS so previews never email real staff.
 */
import { randomUUID } from 'node:crypto';
import { audit, emailDomain } from './audit';
import { recipientAllowed, staffConfig } from './config';
import { q } from './db';

export type EmailKind = 'reset' | 'invite' | 'password-changed' | 'mfa-changed' | 'owner-recovery' | 'account-status';

export interface EmailMessage {
  kind: EmailKind;
  to: string;
  subject: string;
  text: string;
  html: string;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function layout(heading: string, paragraphs: string[], action?: { label: string; url: string }): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.55">${escape(p)}</p>`).join('');
  const button = action
    ? `<p style="margin:22px 0"><a href="${escape(action.url)}" style="background:#10213a;color:#ffffff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600;display:inline-block">${escape(action.label)}</a></p>
       <p style="margin:0 0 14px;font-size:13px;color:#4b5563;word-break:break-all">If the button does not work, copy this address into your browser: ${escape(action.url)}</p>`
    : '';
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f6f8;font-family:Arial,Helvetica,sans-serif;color:#111827">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:28px">
  <p style="margin:0 0 18px;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#6b7280">The Next News · Newsroom security</p>
  <h1 style="margin:0 0 16px;font-size:20px">${escape(heading)}</h1>${body}${button}
  <p style="margin:24px 0 0;font-size:12px;color:#6b7280">The Next News is an educational demonstration newsroom. This message was sent automatically; we never ask for your password, authenticator codes or recovery codes by email.</p>
  </div></body></html>`;
}

function textBody(paragraphs: string[], action?: { label: string; url: string }): string {
  return [...paragraphs, ...(action ? [`${action.label}: ${action.url}`] : []), 'The Next News never asks for your password, authenticator codes or recovery codes by email.'].join('\n\n');
}

export function resetEmail(to: string, name: string, url: string): EmailMessage {
  const paragraphs = [
    `Hello ${name},`,
    'Someone asked to reset the password for your newsroom account. The link below works once and expires in 15 minutes.',
    'Resetting your password signs you out everywhere. Your authenticator app and recovery codes stay the same.',
    'If you did not ask for this, you can ignore this email; your password has not changed.',
  ];
  const action = { label: 'Choose a new password', url };
  return { kind: 'reset', to, subject: 'Reset your newsroom password', text: textBody(paragraphs, action), html: layout('Reset your password', paragraphs, action) };
}

export function inviteEmail(to: string, name: string, roleLabel: string, url: string, inviter: string): EmailMessage {
  const paragraphs = [
    `Hello ${name},`,
    `${inviter} invited you to join The Next News newsroom as ${roleLabel}. The link below expires in 72 hours.`,
    'You will choose your own password. You also need the Staff Access Key, which your administrator shares with you separately; it is never sent by email.',
  ];
  const action = { label: 'Accept invitation', url };
  return { kind: 'invite', to, subject: 'You are invited to The Next News newsroom', text: textBody(paragraphs, action), html: layout('Join the newsroom', paragraphs, action) };
}

export function bootstrapEmail(to: string, name: string, url: string): EmailMessage {
  const paragraphs = [
    `Hello ${name},`,
    'This link activates the first Super Admin account for The Next News newsroom. It works once and expires in 24 hours.',
    'You will choose a password, then receive the first Staff Access Key. Store both in your password manager. On first sign-in you will set up Google Authenticator and save ten recovery codes.',
  ];
  const action = { label: 'Activate owner account', url };
  return { kind: 'invite', to, subject: 'Activate your newsroom owner account', text: textBody(paragraphs, action), html: layout('Activate the owner account', paragraphs, action) };
}

export function noticeEmail(kind: EmailKind, to: string, name: string, subject: string, lines: string[]): EmailMessage {
  const paragraphs = [`Hello ${name},`, ...lines, 'If this was not you, contact your newsroom administrator immediately.'];
  return { kind, to, subject, text: textBody(paragraphs), html: layout(subject, paragraphs) };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function sendViaResend(message: EmailMessage, from: string): Promise<boolean> {
  const config = staffConfig();
  const idempotencyKey = randomUUID();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.email.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
          ...(config.email.replyTo ? { reply_to: config.email.replyTo } : {}),
          tags: [{ name: 'category', value: message.kind.replace(/[^a-z0-9_-]/gi, '_') }],
        }),
        signal: AbortSignal.timeout(8000),
        cache: 'no-store',
      });
      if (response.ok) return true;
      // 4xx other than rate limiting will not succeed on retry.
      if (response.status !== 429 && response.status < 500) {
        console.error('Security email rejected by provider', response.status);
        return false;
      }
    } catch {
      // network error or timeout: retry
    }
    await sleep(400 * 2 ** attempt);
  }
  console.error('Security email could not be delivered after retries');
  return false;
}

/** Sends (or records) one security email. Never throws: account flows must not reveal delivery failures to callers. */
export async function sendSecurityEmail(message: EmailMessage, options: { invite?: boolean; actorId?: string | null; targetId?: string | null } = {}): Promise<boolean> {
  const config = staffConfig();
  const metadata = { kind: message.kind, transport: config.email.transport, emailDomain: emailDomain(message.to) };
  try {
    if (config.email.transport === 'test') {
      await q(`DELETE FROM staff_auth.email_outbox WHERE created_at < now() - interval '1 day'`);
      await q('INSERT INTO staff_auth.email_outbox (recipient, subject, kind, body) VALUES ($1, $2, $3, $4)', [message.to.toLowerCase(), message.subject, message.kind, message.text]);
      await audit({ type: 'email.sent', outcome: 'info', actorId: options.actorId, targetId: options.targetId, metadata });
      return true;
    }
    if (config.email.transport === 'disabled' || !recipientAllowed(config, message.to)) {
      await audit({ type: 'email.blocked', outcome: 'failure', actorId: options.actorId, targetId: options.targetId, metadata: { ...metadata, reason: config.email.transport === 'disabled' ? 'transport-disabled' : 'recipient-not-allowed' } });
      return false;
    }
    const sent = await sendViaResend(message, options.invite ? config.email.inviteFrom : config.email.securityFrom);
    await audit({ type: sent ? 'email.sent' : 'email.failed', outcome: sent ? 'info' : 'failure', actorId: options.actorId, targetId: options.targetId, metadata });
    return sent;
  } catch (error) {
    console.error('Security email failed', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
}

/** Link to a public account page. The token rides in the fragment, which browsers never send to servers or in Referer. */
export function accountLink(page: 'reset' | 'invite', token: string): string {
  return `${staffConfig().origin}/staff-account/${page}#token=${encodeURIComponent(token)}`;
}
