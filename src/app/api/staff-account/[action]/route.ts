import { timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { clientInfo } from '@/staff/client';
import { staffAuthActive, staffConfig } from '@/staff/config';
import { q } from '@/staff/db';
import { acceptInvite, checkResetToken, inviteInfo, resetPassword } from '@/staff/flows';
import { failure, json, readBody, sendAfter, trustedOrigin } from '@/staff/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Params = { params: Promise<{ action: string }> };

/** Public recovery and invitation API. Reachable without the private newsroom path; every token is single-use. */
export async function POST(request: NextRequest, { params }: Params) {
  const { action } = await params;
  if (!staffAuthActive()) return json({ error: 'not-found' }, 404);
  if (!trustedOrigin(request, staffConfig().origin)) return json({ error: 'forbidden' }, 403);
  const info = clientInfo(request.headers);
  const body = await readBody(request);
  try {
    switch (action) {
      case 'reset-check': {
        const result = await checkResetToken(body.token, info);
        return result.ok ? json(result) : failure(result);
      }
      case 'reset': {
        const result = await resetPassword({ token: body.token, password: body.password, info });
        if (!result.ok) return failure(result);
        sendAfter(result.notice);
        return json({ ok: true });
      }
      case 'invite-info': {
        const result = await inviteInfo(body.token, info);
        return result.ok ? json(result) : failure(result);
      }
      case 'invite-accept': {
        const result = await acceptInvite({ token: body.token, password: body.password, staffKey: body.staffKey, info });
        if (!result.ok) return failure(result);
        // The first Staff Access Key (owner bootstrap only) is in this response and nowhere else.
        return json({ ok: true, staffKey: result.staffKey });
      }
      default:
        return json({ error: 'not-found' }, 404);
    }
  } catch (error) {
    console.error('Account request failed', error instanceof Error ? error.message : 'unknown error');
    return json({ error: 'unavailable' }, 503);
  }
}

/**
 * Preview-only test mailbox for automated tests. Exists only when EMAIL_TRANSPORT=test, outside production, with a
 * 32+ character E2E_MAILBOX_SECRET sent in the x-e2e-mailbox-secret header. Everywhere else it is a 404.
 */
export async function GET(request: NextRequest, { params }: Params) {
  const { action } = await params;
  const secret = staffConfig().mailboxSecret;
  if (action !== 'test-mailbox' || !secret || !staffAuthActive()) return json({ error: 'not-found' }, 404);
  const given = Buffer.from(request.headers.get('x-e2e-mailbox-secret') ?? '');
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return json({ error: 'not-found' }, 404);
  const to = (request.nextUrl.searchParams.get('to') ?? '').toLowerCase();
  if (!to || to.length > 254) return json({ error: 'invalid-request' }, 400);
  const messages = await q<{ subject: string; kind: string; body: string; created_at: string }>(
    'SELECT subject, kind, body, created_at FROM staff_auth.email_outbox WHERE recipient = $1 ORDER BY created_at DESC LIMIT 10',
    [to],
  );
  return json({ messages });
}
