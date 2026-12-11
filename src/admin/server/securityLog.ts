/**
 * Authentication log and failure limiter. Stored in Postgres when configured so
 * limits hold across serverless instances; otherwise kept in process memory.
 */
import { createHash, randomUUID } from 'node:crypto';
import { hasDatabase, withWriteLock } from '@/cms/client';
import { deleteRow, findRows, writeRow } from '@/cms/store';

export type AuthEventType =
  | 'access-key-accepted'
  | 'access-key-rejected'
  | 'super-key-accepted'
  | 'super-key-rejected'
  | 'locked-out'
  | 'signed-out';

export interface AuthEvent {
  id: string;
  at: string;
  type: AuthEventType;
  ip: string;
  agent: string;
}

const MAX_EVENTS = 200;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;

interface State {
  events: AuthEvent[];
  failures: Map<string, number[]>;
}

const store = globalThis as unknown as { __tnnAdminSecurity?: State };
const memory: State = (store.__tnnAdminSecurity ??= { events: [], failures: new Map() });

export function maskIp(ip: string): string {
  if (ip.includes(':')) return ip.split(':').slice(0, 3).join(':') + ':…';
  const parts = ip.split('.');
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.x` : 'unknown';
}

function shortAgent(agent: string | null): string {
  if (!agent) return 'Unknown client';
  const browser = /Edg\//.test(agent) ? 'Edge' : /Chrome\//.test(agent) ? 'Chrome' : /Firefox\//.test(agent) ? 'Firefox' : /Safari\//.test(agent) ? 'Safari' : 'Browser';
  const os = /Windows/.test(agent) ? 'Windows' : /Mac OS X/.test(agent) ? 'macOS' : /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Linux/.test(agent) ? 'Linux' : 'Unknown OS';
  return `${browser} on ${os}`;
}

export async function recordAuthEvent(type: AuthEventType, ip: string, agent: string | null): Promise<void> {
  const event: AuthEvent = { id: randomUUID(), at: new Date().toISOString(), type, ip: maskIp(ip), agent: shortAgent(agent) };
  if (hasDatabase()) {
    await writeRow(`auth-event:${event.id}`, 'auth-event', event, -Date.now());
    return;
  }
  memory.events.unshift(event);
  memory.events.length = Math.min(memory.events.length, MAX_EVENTS);
}

export async function listAuthEvents(): Promise<AuthEvent[]> {
  if (!hasDatabase()) return [...memory.events];
  return (await findRows('auth-event', MAX_EVENTS)).map((r) => r.data as AuthEvent);
}

/** IP addresses are only stored as digests. */
const failureKey = (ip: string) => `auth-failure:${createHash('sha256').update(ip).digest('hex').slice(0, 32)}`;

async function recentFailures(ip: string): Promise<number[]> {
  const key = failureKey(ip);
  let list: number[];
  if (hasDatabase()) {
    const rows = await findRows('auth-failure');
    list = (rows.find((r) => r.key === key)?.data as { at: number[] } | undefined)?.at ?? [];
  } else list = memory.failures.get(key) ?? [];
  const now = Date.now();
  return list.filter((t) => now - t < WINDOW_MS);
}

export async function isLockedOut(ip: string): Promise<{ locked: boolean; retryAfterSeconds: number }> {
  const list = await recentFailures(ip);
  if (list.length < MAX_FAILURES) return { locked: false, retryAfterSeconds: 0 };
  const retry = Math.ceil((list[0]! + WINDOW_MS - Date.now()) / 1000);
  return { locked: true, retryAfterSeconds: Math.max(retry, 1) };
}

export async function recordFailure(ip: string): Promise<number> {
  const add = async () => {
    const list = [...(await recentFailures(ip)), Date.now()];
    if (hasDatabase()) await writeRow(failureKey(ip), 'auth-failure', { at: list });
    else memory.failures.set(failureKey(ip), list);
    return Math.max(MAX_FAILURES - list.length, 0);
  };
  // Serialised so parallel guesses cannot each read the same count.
  return hasDatabase() ? withWriteLock(add) : add();
}

/**
 * Lockout check, key verification and failure count as one critical section, so a
 * burst of parallel guesses cannot all pass the check before any failure is recorded.
 */
export async function guardedAttempt(
  ip: string,
  verify: () => Promise<boolean>,
): Promise<{ locked: true; retryAfterSeconds: number } | { locked: false; valid: boolean; remaining: number }> {
  const attempt = async () => {
    const lock = await isLockedOut(ip);
    if (lock.locked) return { locked: true as const, retryAfterSeconds: lock.retryAfterSeconds };
    if (await verify()) return { locked: false as const, valid: true, remaining: MAX_FAILURES };
    return { locked: false as const, valid: false, remaining: await recordFailure(ip) };
  };
  return hasDatabase() ? withWriteLock(attempt) : attempt();
}

export async function clearFailures(ip: string): Promise<void> {
  if (hasDatabase()) await deleteRow(failureKey(ip));
  else memory.failures.delete(failureKey(ip));
}
