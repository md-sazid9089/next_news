/**
 * Who is making this request, and what may they do. One place decides between the legacy shared-key session and a staff
 * session according to STAFF_AUTH_MODE:
 *   legacy     – only the shared keys (current production behaviour).
 *   transition – staff sign-in is live; the legacy session still works, but only for newsroom content (it can never
 *                manage staff, keys or the staff audit trail), so the owner can enroll before the cut-over.
 *   staff      – only staff sessions; legacy endpoints answer 404.
 */
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE as LEGACY_COOKIE, verifyToken } from '@/admin/server/session';
import { legacyAuthAllowed, staffAuthActive } from './config';
import { ALL_PERMISSIONS, can, type Permission, type Role } from './rbac';
import { SESSION_COOKIE, validateSession, type StaffSession } from './sessions';

export type Principal =
  | { kind: 'staff'; role: Role; session: StaffSession; expiresAt: number }
  | { kind: 'legacy'; role: 'SUPER_ADMIN'; expiresAt: number; issuedAt: number; sid: string };

const LEGACY_DENIED: ReadonlySet<Permission> = new Set(['staff.manage', 'keys.manage', 'account.self']);

export function allowed(principal: Principal | null, permission: Permission): boolean {
  if (!principal) return false;
  if (principal.kind === 'legacy') return !LEGACY_DENIED.has(permission) && can('SUPER_ADMIN', permission);
  return can(principal.role, permission);
}

async function resolve(staffToken: string | undefined, legacyToken: string | undefined, touch = true): Promise<Principal | null> {
  if (staffAuthActive() && staffToken) {
    const session = await validateSession(staffToken, touch);
    if (session) return { kind: 'staff', role: session.role, session, expiresAt: Date.parse(session.expiresAt) };
  }
  if (legacyAuthAllowed()) {
    const legacy = verifyToken(legacyToken, 'session');
    if (legacy) return { kind: 'legacy', role: 'SUPER_ADMIN', expiresAt: legacy.exp * 1000, issuedAt: legacy.iat * 1000, sid: legacy.sid };
  }
  return null;
}

/** For server components and layouts. */
export async function currentPrincipal(): Promise<Principal | null> {
  const store = await cookies();
  return resolve(store.get(SESSION_COOKIE)?.value, store.get(LEGACY_COOKIE)?.value);
}

/** For route handlers. `touch: false` for status polls that must not count as activity. */
export async function requestPrincipal(request: NextRequest, touch = true): Promise<Principal | null> {
  return resolve(request.cookies.get(SESSION_COOKIE)?.value, request.cookies.get(LEGACY_COOKIE)?.value, touch);
}

/** What the browser needs to shape the console (navigation, hidden actions). The server still checks every call. */
export function principalSummary(principal: Principal) {
  const permissions = ALL_PERMISSIONS.filter((p) => allowed(principal, p));
  return {
    permissions,
    kind: principal.kind,
    role: principal.role,
    name: principal.kind === 'staff' ? principal.session.name : 'Super Admin (shared key)',
    email: principal.kind === 'staff' ? principal.session.email : '',
    userId: principal.kind === 'staff' ? principal.session.userId : '',
    mfaEnabled: principal.kind === 'staff' ? principal.session.mfaEnabled : false,
    expiresAt: principal.expiresAt,
  };
}

export type PrincipalSummary = ReturnType<typeof principalSummary>;
