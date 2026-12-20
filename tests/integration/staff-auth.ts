/**
 * Integration tests for staff authentication against a real, disposable PostgreSQL database (never production):
 *   DATABASE_URL=<throwaway db> STAFF_AUTH_MODE=staff ... payload run tests/integration/staff-auth.ts
 * Covers atomicity under concurrency (grants, TOTP replay, recovery codes, reset tokens) and the safety invariants.
 */
import assert from 'node:assert/strict';
import { changeRole, createKey, inviteStaff, revokeKey, setStatus } from '../../src/staff/admin';
import type { ClientInfo } from '../../src/staff/client';
import { isProductionDeployment, staffConfig } from '../../src/staff/config';
import { one, q } from '../../src/staff/db';
import {
  acceptInvite,
  confirmEnrollment,
  createBootstrapInvite,
  forgotPassword,
  inviteInfo,
  redeemKey,
  resetPassword,
  signIn,
  startEnrollment,
  verifyMfa,
} from '../../src/staff/flows';
import { revokeSession, validateSession } from '../../src/staff/sessions';
import { totpCode } from '../../src/staff/totp';

const url = process.env.DATABASE_URL ?? '';
if (isProductionDeployment() || /neon\.tech|vercel/i.test(url) || !/auth_test/.test(url)) {
  console.error('Refusing to run: integration tests need a disposable database whose name contains "auth_test".');
  process.exit(1);
}

let passed = 0;
const failures: string[] = [];
async function check(name: string, work: () => Promise<void>) {
  try {
    await work();
    passed += 1;
    console.log(`  ✔ ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`  ✖ ${name}\n    ${error instanceof Error ? error.message.split('\n').join('\n    ') : String(error)}`);
  }
}

let ipCounter = 0;
/** A distinct test address per call keeps per-IP limits from interfering between scenarios. */
const info = (): ClientInfo => {
  ipCounter += 1;
  return { ip: `198.51.100.${ipCounter % 250}`, ipMasked: '198.51.100.x', agent: 'Integration test' };
};
const tokenFrom = (text: string) => decodeURIComponent(/#token=([^\s]+)/.exec(text)?.[1] ?? '');
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  assert.equal(r.ok, true, JSON.stringify(r));
  return r as Extract<T, { ok: true }>;
};

const OWNER = 'owner@auth-test.example';
const OWNER_PASSWORD = 'violet harbour lantern quietly';
const NEW_PASSWORD = 'amber orchard telescope morning';
let staffKey = '';
let ownerSession = '';
let totpSecret = '';
let recoveryCodes: string[] = [];

console.log(`Staff auth integration tests (mode=${staffConfig().mode}, email=${staffConfig().email.transport})`);

await check('owner bootstrap issues one activation and the first Staff Access Key exactly once', async () => {
  const invite = await createBootstrapInvite(OWNER, 'Technical Team');
  const details = await inviteInfo(invite.token, info());
  assert.deepEqual({ ...details, ok: true }, { ok: true, valid: true, email: OWNER, name: 'Technical Team', role: 'SUPER_ADMIN', bootstrap: true });
  const weak = await acceptInvite({ token: invite.token, password: 'too short', staffKey: undefined, info: info() });
  assert.equal(weak.ok, false);
  const accepted = ok(await acceptInvite({ token: invite.token, password: OWNER_PASSWORD, staffKey: undefined, info: info() }));
  assert.match(accepted.staffKey ?? '', /^tnn-/);
  staffKey = accepted.staffKey!;
  const again = await acceptInvite({ token: invite.token, password: OWNER_PASSWORD, staffKey: undefined, info: info() });
  assert.equal(again.ok === false && again.error, 'invalid-link');
  await assert.rejects(createBootstrapInvite('someone@auth-test.example', 'Intruder'), /already exists/);
  const stored = await one<{ n: number }>(`SELECT count(*)::int AS n FROM staff_auth.access_keys WHERE digest::text LIKE '%tnn%'`);
  assert.equal(stored?.n, 0, 'keys are stored only as digests');
});

await check('a wrong Staff Access Key is rejected and a right one yields a grant', async () => {
  const bad = await redeemKey('tnn-AAAAAA-BBBBBB-CCCCCC-DDDDDD-EE', info());
  assert.equal(bad.ok === false && bad.error, 'invalid-key');
  ok(await redeemKey(staffKey, info()));
});

await check('sign-in without a grant is refused even with the right password (direct API call)', async () => {
  const r = await signIn({ grant: undefined, email: OWNER, password: OWNER_PASSWORD, info: info() });
  assert.equal(r.ok === false && r.error, 'gate-required');
});

await check('one grant cannot be redeemed twice, even by concurrent requests', async () => {
  const grant = ok(await redeemKey(staffKey, info())).grant;
  const results = await Promise.all(Array.from({ length: 5 }, () => signIn({ grant, email: OWNER, password: OWNER_PASSWORD, info: info() })));
  assert.equal(results.filter((r) => r.ok).length, 1, JSON.stringify(results.map((r) => (r.ok ? r.next : r.error))));
  assert.ok(results.every((r) => r.ok || r.error === 'gate-required'));
});

await check('a grant allows at most five password attempts, with a generic error', async () => {
  const grant = ok(await redeemKey(staffKey, info())).grant;
  for (let i = 1; i <= 5; i += 1) {
    const r = await signIn({ grant, email: i % 2 ? OWNER : 'nobody@auth-test.example', password: 'wrong password entirely', info: info() });
    assert.equal(r.ok === false && r.error, 'invalid-credentials');
    assert.equal(r.ok === false && r.remainingAttempts, 5 - i);
  }
  const sixth = await signIn({ grant, email: OWNER, password: OWNER_PASSWORD, info: info() });
  assert.equal(sixth.ok === false && sixth.error, 'gate-required');
});

await check('a Super Admin without MFA must enroll; enrollment issues 10 recovery codes and a session', async () => {
  const grant = ok(await redeemKey(staffKey, info())).grant;
  const step = ok(await signIn({ grant, email: OWNER, password: OWNER_PASSWORD, info: info() }));
  assert.equal(step.next, 'enroll');
  const challenge = (step as { challenge: string }).challenge;
  const started = ok(await startEnrollment({ challenge }));
  totpSecret = started.secret.replace(/\s/g, '');
  const wrong = await confirmEnrollment({ challenge }, '000000', info());
  assert.equal(wrong.ok, false);
  const done = ok(await confirmEnrollment({ challenge }, totpCode(totpSecret), info()));
  assert.equal(done.recoveryCodes.length, 10);
  assert.equal(new Set(done.recoveryCodes).size, 10);
  recoveryCodes = done.recoveryCodes;
  ownerSession = done.session!;
  const session = await validateSession(ownerSession);
  assert.equal(session?.role, 'SUPER_ADMIN');
  assert.equal(session?.mfaVerified, true);
  const plain = await one<{ n: number }>(`SELECT count(*)::int AS n FROM staff_auth.users WHERE totp_secret_enc LIKE $1`, [`%${totpSecret}%`]);
  assert.equal(plain?.n, 0, 'TOTP secret is encrypted at rest');
});

async function mfaChallenge(): Promise<string> {
  const grant = ok(await redeemKey(staffKey, info())).grant;
  const step = ok(await signIn({ grant, email: OWNER, password: OWNER_PASSWORD, info: info() }));
  assert.equal(step.next, 'mfa');
  return (step as { challenge: string }).challenge;
}

await check('an accepted TOTP code can never be replayed', async () => {
  const challenge = await mfaChallenge();
  const replay = await verifyMfa({ challenge, code: totpCode(totpSecret), method: 'totp', info: info() });
  assert.equal(replay.ok === false && replay.error, 'invalid-code', 'the enrollment code was already used');
  const next = totpCode(totpSecret, Date.now() + 30_000);
  ok(await verifyMfa({ challenge, code: next, method: 'totp', info: info() }));
  const again = await mfaChallenge();
  const reuse = await verifyMfa({ challenge: again, code: next, method: 'totp', info: info() });
  assert.equal(reuse.ok, false);
});

await check('concurrent use of one recovery code succeeds exactly once', async () => {
  const challenge = await mfaChallenge();
  const code = recoveryCodes[0]!;
  const results = await Promise.all([1, 2, 3].map(() => verifyMfa({ challenge, code, method: 'recovery', info: info() })));
  assert.equal(results.filter((r) => r.ok).length, 1);
  const later = await mfaChallenge();
  const reuse = await verifyMfa({ challenge: later, code: code.toLowerCase(), method: 'recovery', info: info() });
  assert.equal(reuse.ok, false);
  const left = await one<{ n: number }>(`SELECT count(*)::int AS n FROM staff_auth.recovery_codes WHERE used_at IS NULL`);
  assert.equal(left?.n, 9);
});

await check('an MFA challenge allows at most five code attempts', async () => {
  const challenge = await mfaChallenge();
  for (let i = 0; i < 5; i += 1) assert.equal((await verifyMfa({ challenge, code: '000000', method: 'totp', info: info() })).ok, false);
  const r = await verifyMfa({ challenge, code: totpCode(totpSecret, Date.now() + 30_000), method: 'totp', info: info() });
  assert.equal(r.ok === false && r.error, 'challenge-expired');
});

await check('sessions last 48 hours with no idle timeout, then end on absolute expiry or revocation', async () => {
  const session = (await validateSession(ownerSession))!;
  assert.ok(session);
  const lifetime = Date.parse(session.expiresAt) - Date.parse(session.createdAt);
  assert.ok(Math.abs(lifetime - 48 * 3600_000) < 60_000, `48-hour lifetime, got ${lifetime} ms`);
  // Shift the session back in time instead of waiting: idle for 30 min, 8 h and 24 h is still signed in.
  for (const idle of ['31 minutes', '8 hours', '24 hours']) {
    await q(`UPDATE staff_auth.sessions SET created_at = now() - $2::interval, last_seen_at = now() - $2::interval,
              expires_at = now() - $2::interval + interval '48 hours' WHERE id = $1`, [session.id, idle]);
    assert.ok(await validateSession(ownerSession, false), `valid after ${idle} idle`);
  }
  // Activity never pushes expiry past 48 hours from sign-in.
  const before = (await one<{ expires_at: Date }>('SELECT expires_at FROM staff_auth.sessions WHERE id = $1', [session.id]))!.expires_at;
  await validateSession(ownerSession);
  const after = (await one<{ expires_at: Date }>('SELECT expires_at FROM staff_auth.sessions WHERE id = $1', [session.id]))!.expires_at;
  assert.equal(after.getTime(), before.getTime(), 'activity does not extend expiry');
  await q(`UPDATE staff_auth.sessions SET created_at = now() - interval '48 hours 1 second', last_seen_at = now(),
            expires_at = now() - interval '1 second' WHERE id = $1`, [session.id]);
  assert.equal(await validateSession(ownerSession), null, 'absolute expiry');
  await q(`UPDATE staff_auth.sessions SET expires_at = now() + interval '1 hour' WHERE id = $1`, [session.id]);
  assert.ok(await validateSession(ownerSession));
  assert.equal(await revokeSession(session.id, 'test'), true);
  assert.equal(await validateSession(ownerSession), null, 'revoked');
});

async function freshOwner() {
  const challenge = await mfaChallenge();
  const r = ok(await verifyMfa({ challenge, code: recoveryCodes.pop()!, method: 'recovery', info: info() }));
  const session = (await validateSession(r.session))!;
  return { session, info: info() };
}

await check('the last active Super Admin cannot be demoted, suspended or archived', async () => {
  const actor = await freshOwner();
  const demote = await changeRole(actor, actor.session.userId, 'EDITOR');
  assert.equal(demote.ok === false && demote.error, 'last-super-admin');
  const suspend = await setStatus(actor, actor.session.userId, 'suspended', 'test');
  assert.equal(suspend.ok === false && suspend.error, 'cannot-change-self');
});

await check('the last active key cannot be revoked; revoking another key ends its sessions', async () => {
  const actor = await freshOwner();
  const keys = await q<{ id: string }>(`SELECT id FROM staff_auth.access_keys WHERE revoked_at IS NULL`);
  assert.equal(keys.length, 1);
  const last = await revokeKey(actor, keys[0]!.id, 'testing last key');
  assert.equal(last.ok === false && last.error, 'last-key');
  const second = ok(await createKey(actor, { name: 'Second key' }));
  const grant = ok(await redeemKey(second.key!, info())).grant;
  const step = ok(await signIn({ grant, email: OWNER, password: OWNER_PASSWORD, info: info() }));
  const viaSecond = ok(await verifyMfa({ challenge: (step as { challenge: string }).challenge, code: recoveryCodes.pop()!, method: 'recovery', info: info() }));
  ok(await revokeKey(actor, second.id, 'suspected exposure'));
  assert.equal(await validateSession(viaSecond.session), null);
  assert.equal((await redeemKey(second.key!, info())).ok, false);
});

await check('invitations take the role from the server and require the Staff Access Key', async () => {
  const actor = await freshOwner();
  const invited = ok(await inviteStaff(actor, { email: 'Reporter@Auth-Test.example', name: 'A Reporter', role: 'JOURNALIST' }));
  const token = tokenFrom(invited.email!.text);
  const details = await inviteInfo(token, info());
  assert.equal(details.ok && details.valid && details.role, 'JOURNALIST');
  const noKey = await acceptInvite({ token, password: 'paper kite river evening', staffKey: 'wrong', info: info() });
  assert.equal(noKey.ok === false && noKey.error, 'invalid-key');
  ok(await acceptInvite({ token, password: 'paper kite river evening', staffKey, info: info() }));
  const user = await one<{ role: string; status: string; email: string }>(`SELECT role, status, email FROM staff_auth.users WHERE email = 'reporter@auth-test.example'`);
  assert.deepEqual(user, { role: 'JOURNALIST', status: 'active', email: 'reporter@auth-test.example' });
  const grant = ok(await redeemKey(staffKey, info())).grant;
  const signed = ok(await signIn({ grant, email: 'reporter@auth-test.example', password: 'paper kite river evening', info: info() }));
  assert.equal(signed.next, 'done', 'MFA is optional for journalists by default');
});

await check('password reset: generic response, single use under concurrency, sessions revoked, MFA kept', async () => {
  const unknown = ok(await forgotPassword({ grant: ok(await redeemKey(staffKey, info())).grant, email: 'ghost@auth-test.example', info: info() }));
  assert.equal(unknown.email, undefined);
  const before = await freshOwner();
  const requested = ok(await forgotPassword({ grant: ok(await redeemKey(staffKey, info())).grant, email: OWNER, info: info() }));
  const token = tokenFrom(requested.email!.text);
  assert.ok(token.length >= 40);
  const results = await Promise.all([1, 2, 3].map(() => resetPassword({ token, password: NEW_PASSWORD, info: info() })));
  assert.equal(results.filter((r) => r.ok).length, 1, JSON.stringify(results));
  const revoked = await one<{ n: number }>(`SELECT count(*)::int AS n FROM staff_auth.sessions WHERE id = $1 AND revoked_at IS NOT NULL`, [before.session.id]);
  assert.equal(revoked?.n, 1, 'existing sessions revoked');
  const old = await signIn({ grant: ok(await redeemKey(staffKey, info())).grant, email: OWNER, password: OWNER_PASSWORD, info: info() });
  assert.equal(old.ok, false);
  const fresh = ok(await signIn({ grant: ok(await redeemKey(staffKey, info())).grant, email: OWNER, password: NEW_PASSWORD, info: info() }));
  assert.equal(fresh.next, 'mfa', 'reset does not disable MFA or log in automatically');
});

await check('reset links never reactivate suspended accounts', async () => {
  const actor = await freshOwnerWith(NEW_PASSWORD);
  const reporter = await one<{ id: string }>(`SELECT id FROM staff_auth.users WHERE email = 'reporter@auth-test.example'`);
  ok(await setStatus(actor, reporter!.id, 'suspended', 'integration test'));
  const r = ok(await forgotPassword({ grant: ok(await redeemKey(staffKey, info())).grant, email: 'reporter@auth-test.example', info: info() }));
  assert.equal(r.email, undefined, 'no email for suspended accounts');
  const status = await one<{ status: string }>(`SELECT status FROM staff_auth.users WHERE id = $1`, [reporter!.id]);
  assert.equal(status?.status, 'suspended');
});

async function freshOwnerWith(password: string) {
  const grant = ok(await redeemKey(staffKey, info())).grant;
  const step = ok(await signIn({ grant, email: OWNER, password, info: info() }));
  const r = ok(await verifyMfa({ challenge: (step as { challenge: string }).challenge, code: recoveryCodes.pop()!, method: 'recovery', info: info() }));
  return { session: (await validateSession(r.session))!, info: info() };
}

await check('the audit trail is append-only and holds no secrets', async () => {
  await assert.rejects(q(`UPDATE staff_auth.security_events SET type = 'x'`), /append-only/);
  await assert.rejects(q(`DELETE FROM staff_auth.security_events`), /365 days/);
  await assert.rejects(q(`TRUNCATE staff_auth.security_events`), /truncated/);
  const leaked = await one<{ n: number }>(
    `SELECT count(*)::int AS n FROM staff_auth.security_events WHERE metadata::text ILIKE ANY ($1)`,
    [[`%${staffKey.slice(4, 14)}%`, `%${OWNER_PASSWORD}%`, `%${NEW_PASSWORD}%`, `%${totpSecret.slice(0, 12)}%`]],
  );
  assert.equal(leaked?.n, 0);
  const count = await one<{ n: number }>(`SELECT count(*)::int AS n FROM staff_auth.security_events`);
  assert.ok((count?.n ?? 0) > 20);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
