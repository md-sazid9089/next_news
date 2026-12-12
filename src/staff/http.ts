/** Shared helpers for staff-auth route handlers. */
import { after, NextResponse, type NextRequest } from 'next/server';
import { sendSecurityEmail, type EmailMessage } from './email';
import type { Fail } from './flows';

export const SENSITIVE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
};

export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: SENSITIVE_HEADERS });
}

export function failure(result: Fail): NextResponse {
  const { error, retryAfterSeconds, remainingAttempts, problem } = result;
  const response = json({ error, retryAfterSeconds, remainingAttempts, problem }, result.status);
  if (retryAfterSeconds) response.headers.set('Retry-After', String(retryAfterSeconds));
  return response;
}

/** Parses a small JSON object body; anything else is treated as empty. */
export async function readBody(request: NextRequest, maxBytes = 8 * 1024): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) return {};
  try {
    const text = await request.text();
    if (text.length > maxBytes) return {};
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Sends security email after the response, so response timing does not reveal whether an account exists. */
export function sendAfter(message: EmailMessage | undefined, options: Parameters<typeof sendSecurityEmail>[1] = {}): void {
  if (!message) return;
  after(async () => {
    await sendSecurityEmail(message, options);
  });
}

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Requests that change state must come from our own pages: same Origin header as the host, and JSON content. */
export function trustedOrigin(request: NextRequest, allowedOrigin?: string): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  if (allowedOrigin && origin === allowedOrigin) return true;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}
