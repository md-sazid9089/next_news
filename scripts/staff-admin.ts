/**
 * Offline staff administration, run by an operator with direct database access (never exposed over HTTP):
 *
 *   pnpm staff:admin <command> [name=value …]                   (or set STAFF_CMD and the STAFF_* variables)
 *
 *   status                                   Counts of accounts, active Super Admins and active keys. Prints no secrets.
 *   bootstrap-owner email=E name=N           First Super Admin only: refuses when an active Super Admin exists.
 *                                            Emails a single-use activation link (24 h).
 *   recover-owner email=E reason="R"         Emergency: the owner lost both authenticator and recovery codes.
 *                                            Revokes sessions, clears MFA, emails a 15-minute reset link. Audited.
 *   create-key name=N                        Emergency Staff Access Key (e.g. every key was revoked). Printed once.
 *   seed-e2e                                 Preview only: deterministic test accounts for automated tests.
 *
 * link-file=PATH writes the activation/reset link to a new file readable only by you, instead of relying on email
 * (for an owner running this personally while email is not configured). Open the file, copy the link into a browser,
 * use the link, then delete the file. print-link prints it to the terminal instead. Never paste either into chats,
 * tickets or AI assistants: the link is a single-use credential for the account.
 */
import { writeFileSync } from 'node:fs';
import { audit } from '../src/staff/audit';
import { isProductionDeployment, staffConfig } from '../src/staff/config';
import { tokenDigest, randomToken } from '../src/staff/crypto';
import { q, tx, txOne } from '../src/staff/db';
import { accountLink, resetEmail, sendSecurityEmail } from '../src/staff/email';
import { createBootstrapInvite, normalizeEmail, RESET_SECONDS } from '../src/staff/flows';
import { createAccessKey, keyDigest } from '../src/staff/gate';
import { clearMfa, sealTotp } from '../src/staff/mfa';
import { hashPassword } from '../src/staff/password';
import { revokeUserSessions } from '../src/staff/sessions';

const argv = process.argv.slice(2).map(String);
const COMMANDS = ['status', 'bootstrap-owner', 'recover-owner', 'create-key', 'seed-e2e'];
const command = argv.find((a) => COMMANDS.includes(a)) ?? process.env.STAFF_CMD ?? '';
/**
 * Options are written `name=value` (for example `reason="lost phone"`). `payload run` parses and drops `--name value`
 * flags before the script sees them, so that form only works when the script is run some other way.
 */
function option(name: string): string | undefined {
  const pair = argv.find((a) => a.startsWith(`${name}=`));
  if (pair !== undefined) return pair.slice(name.length + 1);
  const index = argv.indexOf(`--${name}`);
  if (index >= 0 && argv[index + 1] && !argv[index + 1]!.startsWith('--')) return argv[index + 1];
  return process.env[`STAFF_${name.toUpperCase().replace(/-/g, '_')}`];
}
const printLink = argv.includes('print-link') || argv.includes('--print-link') || process.env.STAFF_PRINT_LINK === '1';
const linkFile = option('link-file');

/** Hands a single-use link to the operator: a new private file (never overwritten), or the terminal. */
function deliverLink(label: string, link: string, note = ''): boolean {
  if (linkFile) {
    writeFileSync(linkFile, `${label}\n${link}\n${note ? `${note}\n` : ''}Delete this file after using the link.\n`, { flag: 'wx', mode: 0o600 });
    console.log(`${label.replace(/:$/, '')} written to ${linkFile}. Open it yourself; do not share it.`);
    return true;
  }
  if (printLink) {
    console.log(`${label}\n${link}${note ? `\n${note}` : ''}`);
    return true;
  }
  return false;
}

function fail(message: string): never {
  console.error(`staff-admin: ${message}`);
  process.exit(1);
}

const config = staffConfig();
if (!config.ready) fail(`staff authentication is not configured: ${config.problems.join('; ')}`);

async function status() {
  const [row] = await q<{ users: number; owners: number; keys: number; invited: number }>(
    `SELECT (SELECT count(*)::int FROM staff_auth.users WHERE status = 'active') AS users,
            (SELECT count(*)::int FROM staff_auth.users WHERE status = 'active' AND role = 'SUPER_ADMIN') AS owners,
            (SELECT count(*)::int FROM staff_auth.users WHERE status = 'invited') AS invited,
            (SELECT count(*)::int FROM staff_auth.access_keys WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())) AS keys`,
  );
  console.log(`mode=${config.mode} email=${config.email.transport} activeAccounts=${row?.users} activeSuperAdmins=${row?.owners} pendingInvitations=${row?.invited} activeKeys=${row?.keys}`);
}

async function bootstrapOwner() {
  const email = normalizeEmail(option('email') ?? config.ownerEmail);
  const name = (option('name') ?? 'Technical Team').trim();
  if (!email) fail('give email=ADDRESS (or set OWNER_EMAIL)');
  const invite = await createBootstrapInvite(email, name);
  if (deliverLink('Activation link (single use, 24 hours):', accountLink('invite', invite.token))) return;
  const sent = await sendSecurityEmail(invite.email, { invite: true, targetId: invite.userId });
  console.log(sent ? `Activation email sent to the owner address (${config.email.transport}).` : 'The activation email could not be sent. Configure email, or rerun with link-file=PATH.');
}

async function recoverOwner() {
  const email = normalizeEmail(option('email'));
  const reason = (option('reason') ?? '').trim();
  if (!email || reason.length < 8) fail('give email=ADDRESS and reason="…" of at least 8 characters');
  const result = await tx(async (client) => {
    const user = await txOne<{ id: string; name: string; status: string; role: string }>(client, 'SELECT id, name, status, role FROM staff_auth.users WHERE email = $1 FOR UPDATE', [email]);
    if (!user || user.role !== 'SUPER_ADMIN' || user.status !== 'active') return null;
    await clearMfa(client, user.id);
    const sessions = await revokeUserSessions(client, user.id, 'owner-recovery');
    await client.query(`UPDATE staff_auth.tokens SET revoked_at = now() WHERE user_id = $1 AND purpose = 'reset' AND consumed_at IS NULL AND revoked_at IS NULL`, [user.id]);
    const token = randomToken(32);
    await client.query(
      `INSERT INTO staff_auth.tokens (purpose, token_hash, user_id, expires_at) VALUES ('reset', $1, $2, now() + make_interval(secs => $3))`,
      [tokenDigest(token), user.id, RESET_SECONDS],
    );
    await audit({ type: 'owner.recovery', outcome: 'success', targetId: user.id, metadata: { reason: reason.slice(0, 200), sessions, method: 'offline-command' } }, client);
    return { token, user };
  });
  if (!result) fail('no active Super Admin with that email address');
  const link = accountLink('reset', result.token);
  if (deliverLink('Reset link (single use, 15 minutes):', link, 'Two-step verification was cleared; set it up again at the next sign-in.')) return;
  const sent = await sendSecurityEmail(resetEmail(email, result.user.name, link), { targetId: result.user.id });
  console.log(sent ? 'Recovery email sent. Two-step verification was cleared and every session signed out.' : 'The recovery email could not be sent. Rerun with link-file=PATH.');
}

async function createKey() {
  const name = (option('name') ?? '').trim();
  if (!name || name.length > 80) fail('give name="…"');
  const created = await tx(async (client) => {
    const key = await createAccessKey(client, { name, createdBy: null });
    await audit({ type: 'key.created', outcome: 'success', metadata: { keyId: key.id, keyName: name, reason: 'offline-command' } }, client);
    return key;
  });
  console.log(`New Staff Access Key "${name}" (shown once; store it in a password manager now):\n${created.key}`);
}

/** Preview test accounts from E2E_* variables (never real staff, never production). */
async function seedE2e() {
  if (isProductionDeployment() || config.production) fail('seed-e2e never runs against production');
  if (config.email.transport !== 'test') fail('seed-e2e requires EMAIL_TRANSPORT=test');
  const password = process.env.E2E_STAFF_PASSWORD ?? '';
  const key = process.env.E2E_STAFF_KEY ?? '';
  const domain = process.env.E2E_EMAIL_DOMAIN ?? 'e2e.nextnews.test';
  const secrets = { SUPER_ADMIN: process.env.E2E_TOTP_SUPER ?? '', EDITOR: process.env.E2E_TOTP_EDITOR ?? '' };
  if (password.length < 15 || key.length < 20 || !secrets.SUPER_ADMIN || !secrets.EDITOR) fail('set E2E_STAFF_PASSWORD, E2E_STAFF_KEY, E2E_TOTP_SUPER and E2E_TOTP_EDITOR');
  const hash = await hashPassword(password);
  await tx(async (client) => {
    await client.query(`INSERT INTO staff_auth.access_keys (name, digest) VALUES ('E2E test key', $1) ON CONFLICT (digest) DO NOTHING`, [keyDigest(key)]);
    // Retire earlier test keys (for example after the test key or the pepper changed).
    await client.query(`UPDATE staff_auth.access_keys SET revoked_at = now() WHERE name = 'E2E test key' AND digest <> $1 AND revoked_at IS NULL`, [keyDigest(key)]);
    const accounts = [
      { email: `e2e-super@${domain}`, name: 'E2E Super Admin', role: 'SUPER_ADMIN', totp: secrets.SUPER_ADMIN },
      { email: `e2e-editor@${domain}`, name: 'E2E Editor', role: 'EDITOR', totp: secrets.EDITOR },
      { email: `e2e-journalist@${domain}`, name: 'E2E Journalist', role: 'JOURNALIST', totp: '' },
      { email: `e2e-journalist2@${domain}`, name: 'E2E Second Journalist', role: 'JOURNALIST', totp: '' },
    ];
    for (const account of accounts) {
      const row = await txOne<{ id: string }>(
        client,
        `INSERT INTO staff_auth.users (email, name, role, status, mfa_required, password_hash, password_changed_at, email_verified_at)
         VALUES ($1, $2, $3, 'active', $4, $5, now(), now())
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, status = 'active', mfa_required = EXCLUDED.mfa_required,
           password_hash = EXCLUDED.password_hash, updated_at = now()
         RETURNING id`,
        [account.email, account.name, account.role, Boolean(account.totp), hash],
      );
      if (account.totp) {
        await client.query(
          'UPDATE staff_auth.users SET totp_secret_enc = $2, totp_enabled_at = now(), totp_last_step = NULL WHERE id = $1',
          [row!.id, sealTotp(row!.id, account.totp)],
        );
      } else {
        await clearMfa(client, row!.id);
      }
    }
    await client.query(`UPDATE staff_auth.settings SET require_mfa_all = false WHERE id = 1`);
  });
  console.log(`Seeded 4 preview test accounts at @${domain} and the E2E test key.`);
}

const run: Record<string, () => Promise<void>> = {
  status,
  'bootstrap-owner': bootstrapOwner,
  'recover-owner': recoverOwner,
  'create-key': createKey,
  'seed-e2e': seedE2e,
};

if (!run[command]) fail(`unknown command. Use one of: ${COMMANDS.join(', ')}`);
await run[command]!();
process.exit(0);
