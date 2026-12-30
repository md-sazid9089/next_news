/**
 * Append-only security audit trail (the table rejects updates, truncation and deletion of rows younger than a year).
 * Metadata is restricted to an allow-list of non-secret fields, so passwords, keys, tokens, TOTP secrets, recovery codes
 * and cookies can never be written here even by mistake.
 */
import type { Queryable } from './db';
import { q } from './db';

export type SecurityEventType =
  | 'gate.accepted' | 'gate.rejected' | 'gate.limited'
  | 'signin.success' | 'signin.failure' | 'signin.limited' | 'signin.blocked'
  | 'mfa.success' | 'mfa.failure' | 'mfa.recovery-used' | 'mfa.enrolled' | 'mfa.reset' | 'mfa.disabled' | 'mfa.codes-regenerated'
  | 'session.signed-out' | 'session.revoked' | 'session.reauth' | 'session.reauth-failed'
  | 'password.reset-requested' | 'password.reset' | 'password.changed' | 'password.breach-check-unavailable'
  | 'invite.sent' | 'invite.resent' | 'invite.cancelled' | 'invite.accepted'
  | 'staff.role-changed' | 'staff.suspended' | 'staff.reactivated' | 'staff.archived' | 'staff.mfa-policy'
  | 'key.created' | 'key.rotated' | 'key.revoked'
  | 'owner.bootstrap' | 'owner.recovery'
  | 'email.sent' | 'email.failed' | 'email.blocked'
  | 'enquiry.status' | 'enquiry.list' | 'enquiry.updated' | 'epaper.changed' | 'access.denied';

export interface SecurityEventInput {
  type: SecurityEventType;
  outcome: 'success' | 'failure' | 'info';
  actorId?: string | null;
  targetId?: string | null;
  ipMasked?: string;
  agent?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

const SAFE_METADATA = new Set([
  'reason', 'role', 'previousRole', 'method', 'keyId', 'keyName', 'sessions', 'count', 'kind', 'emailDomain', 'status',
  'required', 'transport', 'remaining', 'permission', 'resource', 'bootstrap', 'scope',
]);

function clean(metadata: SecurityEventInput['metadata'] = {}): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (!SAFE_METADATA.has(key)) continue;
    out[key] = typeof value === 'string' ? value.slice(0, 200) : value;
  }
  return out;
}

export async function audit(event: SecurityEventInput, client?: Queryable): Promise<void> {
  const text = `INSERT INTO staff_auth.security_events (type, outcome, actor_id, target_id, ip_masked, agent, metadata)
                VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`;
  const values = [
    event.type,
    event.outcome,
    event.actorId ?? null,
    event.targetId ?? null,
    event.ipMasked ?? '',
    (event.agent ?? '').slice(0, 80),
    JSON.stringify(clean(event.metadata)),
  ];
  if (client) await client.query(text, values);
  else await q(text, values);
}

/** For metadata: the domain only, never the full address of someone who may not have an account. */
export function emailDomain(email: string): string {
  return email.split('@')[1]?.slice(0, 100) ?? '';
}

export interface SecurityEventRow {
  id: string;
  at: string;
  type: string;
  outcome: string;
  actor: string | null;
  target: string | null;
  ip_masked: string;
  agent: string;
  metadata: Record<string, unknown>;
}

export async function listSecurityEvents(limit = 200, targetId?: string): Promise<SecurityEventRow[]> {
  return q<SecurityEventRow>(
    `SELECT e.id::text, e.at, e.type, e.outcome, a.name AS actor, t.name AS target, e.ip_masked, e.agent, e.metadata
       FROM staff_auth.security_events e
       LEFT JOIN staff_auth.users a ON a.id = e.actor_id
       LEFT JOIN staff_auth.users t ON t.id = e.target_id
      WHERE ($2::uuid IS NULL OR e.target_id = $2 OR e.actor_id = $2)
      ORDER BY e.at DESC, e.id DESC LIMIT $1`,
    [Math.min(Math.max(limit, 1), 500), targetId ?? null],
  );
}
