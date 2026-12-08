/**
 * In-memory authentication log and failure limiter. Process-local by design for
 * this frontend phase; replace with persistent storage when a backend exists.
 */
export type AuthEventType =
  | 'access-key-accepted'
  | 'access-key-rejected'
  | 'super-key-accepted'
  | 'super-key-rejected'
  | 'locked-out'
  | 'signed-out';

export interface AuthEvent {
  id: number;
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
  seq: number;
}

const store = globalThis as unknown as { __tnnAdminSecurity?: State };
const state: State = (store.__tnnAdminSecurity ??= { events: [], failures: new Map(), seq: 0 });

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

export function recordAuthEvent(type: AuthEventType, ip: string, agent: string | null) {
  state.events.unshift({ id: ++state.seq, at: new Date().toISOString(), type, ip: maskIp(ip), agent: shortAgent(agent) });
  state.events.length = Math.min(state.events.length, MAX_EVENTS);
}

export function listAuthEvents(): AuthEvent[] {
  return [...state.events];
}

function recentFailures(ip: string): number[] {
  const now = Date.now();
  const list = (state.failures.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  state.failures.set(ip, list);
  return list;
}

export function isLockedOut(ip: string): { locked: boolean; retryAfterSeconds: number } {
  const list = recentFailures(ip);
  if (list.length < MAX_FAILURES) return { locked: false, retryAfterSeconds: 0 };
  const retry = Math.ceil((list[0]! + WINDOW_MS - Date.now()) / 1000);
  return { locked: true, retryAfterSeconds: Math.max(retry, 1) };
}

export function recordFailure(ip: string): number {
  const list = recentFailures(ip);
  list.push(Date.now());
  return Math.max(MAX_FAILURES - list.length, 0);
}

export function clearFailures(ip: string) {
  state.failures.delete(ip);
}
