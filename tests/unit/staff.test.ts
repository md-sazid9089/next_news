/**
 * Unit tests for the dependency-free staff-auth modules. Run with: node --test tests/unit/
 * (Node 26 strips TypeScript types natively; these modules have no local imports.)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  decryptSecret,
  encryptSecret,
  generateRecoveryCode,
  generateStaffKey,
  keyedDigest,
  normalizeCode,
  normalizeStaffKey,
  randomToken,
  safeEqual,
  tokenDigest,
} from '../../src/staff/crypto.ts';
import { checkPasswordLocally, hashPassword, isBreached, passwordLength, verifyPassword } from '../../src/staff/password.ts';
import { can, journalistMayEdit, methodAllowed, pageAllowed, roleRequiresMfa, METHOD_PERMISSIONS } from '../../src/staff/rbac.ts';
import { formatSecret, matchTotp, newTotpSecret, totpCode, totpUri } from '../../src/staff/totp.ts';
import { readStaffConfig, recipientAllowed } from '../../src/staff/config.ts';
import { maskIp, shortAgent } from '../../src/staff/client.ts';

const KEY = Buffer.alloc(32, 7).toString('base64');

describe('crypto', () => {
  it('generates 256-bit URL-safe tokens that never repeat', () => {
    const tokens = new Set(Array.from({ length: 200 }, () => randomToken()));
    assert.equal(tokens.size, 200);
    for (const t of tokens) assert.match(t, /^[A-Za-z0-9_-]{43}$/);
  });

  it('staff keys carry 130 bits from an unambiguous alphabet and normalise when retyped', () => {
    const key = generateStaffKey();
    assert.match(key, /^tnn-[A-HJ-NP-Z2-9]{6}(-[A-HJ-NP-Z2-9]{1,6}){4}$/);
    const compact = key.slice(4).replace(/-/g, '');
    assert.equal(compact.length, 26);
    assert.equal(normalizeStaffKey(key), compact);
    assert.equal(normalizeStaffKey(` ${key.toLowerCase().replace(/-/g, ' ')} `), compact);
  });

  it('recovery codes are 12 characters and normalise case and dashes', () => {
    const code = generateRecoveryCode();
    assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal(normalizeCode(code.toLowerCase().replace(/-/g, ' ')), code.replace(/-/g, ''));
  });

  it('keyed digests are domain-separated and depend on the secret', () => {
    const a = keyedDigest('s'.repeat(32), 'staff-access-key', 'VALUE');
    assert.ok(safeEqual(a, keyedDigest('s'.repeat(32), 'staff-access-key', 'VALUE')));
    assert.ok(!safeEqual(a, keyedDigest('s'.repeat(32), 'recovery-code', 'VALUE')));
    assert.ok(!safeEqual(a, keyedDigest('t'.repeat(32), 'staff-access-key', 'VALUE')));
    assert.equal(tokenDigest('x').length, 32);
  });

  it('AES-256-GCM round-trips and rejects tampering or a different context', () => {
    const sealed = encryptSecret(KEY, 'JBSWY3DPEHPK3PXP', 'totp:user-1');
    assert.match(sealed, /^v1\./);
    assert.notEqual(sealed, encryptSecret(KEY, 'JBSWY3DPEHPK3PXP', 'totp:user-1'), 'random IV');
    assert.equal(decryptSecret(KEY, sealed, 'totp:user-1'), 'JBSWY3DPEHPK3PXP');
    assert.throws(() => decryptSecret(KEY, sealed, 'totp:user-2'));
    const raw = Buffer.from(sealed.slice(3), 'base64url');
    raw[14] = raw[14]! ^ 1;
    assert.throws(() => decryptSecret(KEY, `v1.${raw.toString('base64url')}`, 'totp:user-1'));
    assert.throws(() => encryptSecret(Buffer.alloc(16).toString('base64'), 'x', 'c'));
  });
});

describe('password policy', () => {
  it('enforces 15–128 characters counted as code points, without truncation', () => {
    assert.equal(checkPasswordLocally('short pass'), 'too-short');
    assert.equal(checkPasswordLocally('ঢাকা শহরের রাতের আলো'), null, 'Bangla passphrase is fine');
    assert.equal(passwordLength('🔒'.repeat(15)), 15);
    assert.equal(checkPasswordLocally('🔒🔑🌙⭐🍀🎈🚲📚🎧🌊🍋🧭🪁🎲🛶'), null, 'emoji passphrase');
    assert.equal(checkPasswordLocally('🔒🔑'.repeat(8)), 'repetitive');
    assert.equal(checkPasswordLocally('a'.repeat(10) + 'b'.repeat(119)), 'too-long');
    assert.equal(checkPasswordLocally('river lantern copper meadow'), null);
  });

  it('rejects common, repetitive and personal passwords but has no composition rules', () => {
    assert.equal(checkPasswordLocally('passwordpassword'), 'common');
    assert.equal(checkPasswordLocally('Password Password'), 'common');
    assert.equal(checkPasswordLocally('aaaaaaaaaaaaaaaaaaaa'), 'repetitive');
    assert.equal(checkPasswordLocally('technicalteam2026!', ['technicalteam.nextnews@gmail.com', 'Technical Team']), 'personal');
    assert.equal(checkPasswordLocally('thenextnews-2026', []), 'personal');
    assert.equal(checkPasswordLocally('all lowercase words here'), null);
  });

  it('hashes with Argon2id and verifies, including Unicode normalisation', async () => {
    const hash = await hashPassword('café crème brûlée sunrise');
    assert.match(hash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    assert.equal(await verifyPassword(hash, 'café crème brûlée sunrise'), true);
    assert.equal(await verifyPassword(hash, 'café crème brûlée sunrise'), true, 'NFKC-equivalent input');
    assert.equal(await verifyPassword(hash, 'café crème brûlée sunrisE'), false);
    assert.equal(await verifyPassword(null, 'anything at all here'), false);
    assert.equal(await verifyPassword('not-a-hash', 'anything at all here'), false);
  });

  it('breach check sends only a 5-character hash prefix and parses padded ranges', async () => {
    let requested = '';
    const fake = (async (url: string) => {
      requested = url;
      // SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
      return new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:3861493\r\n0000000000000000000000000000000000:0\r\n', { status: 200 });
    }) as typeof fetch;
    assert.equal(await isBreached('password', fake), true);
    assert.equal(requested, 'https://api.pwnedpasswords.com/range/5BAA6');
    assert.equal(await isBreached('a different long passphrase', fake), false);
    const down = (async () => { throw new Error('offline'); }) as typeof fetch;
    assert.equal(await isBreached('whatever passphrase', down), 'unavailable');
  });
});

describe('TOTP', () => {
  it('accepts the current code and one step of drift, rejects others', () => {
    const secret = newTotpSecret();
    assert.equal(secret.length, 32, '160-bit secret');
    const now = 1_800_000_000_000;
    const step = Math.floor(now / 30_000);
    assert.equal(matchTotp(secret, 'a@b.c', totpCode(secret, now), now), step);
    assert.equal(matchTotp(secret, 'a@b.c', totpCode(secret, now - 30_000), now), step - 1);
    assert.equal(matchTotp(secret, 'a@b.c', totpCode(secret, now + 30_000), now), step + 1);
    assert.equal(matchTotp(secret, 'a@b.c', totpCode(secret, now - 90_000), now), null);
    assert.equal(matchTotp(secret, 'a@b.c', '12345', now), null);
    assert.equal(matchTotp(secret, 'a@b.c', 'abcdef', now), null);
  });

  it('builds an otpauth URI with issuer The Next News and the account email', () => {
    const uri = totpUri('JBSWY3DPEHPK3PXP', 'owner@example.com');
    assert.match(uri, /^otpauth:\/\/totp\/The%20Next%20News:owner%40example\.com\?/);
    assert.match(uri, /issuer=The%20Next%20News/);
    assert.match(uri, /period=30/);
    assert.equal(formatSecret('ABCDEFGH'), 'ABCD EFGH');
  });
});

describe('RBAC', () => {
  it('is deny-by-default for unknown roles, methods and pages', () => {
    assert.equal(can(null, 'content.read'), false);
    assert.equal(can('INTERN' as never, 'content.read'), false);
    assert.equal(methodAllowed('SUPER_ADMIN', 'dropDatabase'), false);
    assert.equal(methodAllowed('SUPER_ADMIN', 'constructor'), false);
    assert.equal(methodAllowed('SUPER_ADMIN', '__proto__'), false);
    assert.equal(pageAllowed('SUPER_ADMIN', '/unknown'), false);
  });

  it('maps every newsroom method to a permission', () => {
    const methods = ['getDashboard', 'listArticles', 'getArticle', 'saveArticle', 'setVersionStatus', 'deleteArticle', 'listQueue', 'listMedia', 'uploadMedia', 'updateMedia', 'deleteMedia', 'listCategories', 'saveCategory', 'deleteCategory', 'listTags', 'saveTag', 'deleteTag', 'listPlacements', 'listCampaigns', 'saveCampaign', 'deleteCampaign', 'getHomepage', 'saveHomepage', 'getAnalytics', 'getSettings', 'saveSettings', 'listActivity', 'listAuthors', 'createAuthor', 'setAuthorOtherName'];
    for (const m of methods) assert.ok(METHOD_PERMISSIONS[m], m);
  });

  it('grants journalists drafting only, editors publishing, super admins administration', () => {
    assert.equal(methodAllowed('JOURNALIST', 'saveArticle'), true);
    assert.equal(methodAllowed('JOURNALIST', 'uploadMedia'), true);
    for (const m of ['deleteArticle', 'saveHomepage', 'saveCampaign', 'saveSettings', 'deleteMedia', 'saveCategory', 'listQueue', 'getAnalytics']) {
      assert.equal(methodAllowed('JOURNALIST', m), false, m);
    }
    assert.equal(methodAllowed('EDITOR', 'deleteArticle'), true);
    assert.equal(methodAllowed('EDITOR', 'saveHomepage'), true);
    assert.equal(methodAllowed('EDITOR', 'saveCampaign'), false);
    assert.equal(methodAllowed('EDITOR', 'saveSettings'), false);
    for (const m of ['createAuthor', 'setAuthorOtherName']) assert.deepEqual((['JOURNALIST', 'EDITOR', 'SUPER_ADMIN'] as const).map((r) => methodAllowed(r, m)), [false, false, true], m);
    assert.equal(can('EDITOR', 'staff.manage'), false);
    assert.equal(can('SUPER_ADMIN', 'staff.manage'), true);
    assert.equal(can('SUPER_ADMIN', 'keys.manage'), true);
    assert.equal(pageAllowed('JOURNALIST', '/staff'), false);
    assert.equal(pageAllowed('EDITOR', '/access-keys'), false);
    assert.equal(pageAllowed('JOURNALIST', '/account'), true);
  });

  it('requires MFA for Super Admins and Editors', () => {
    assert.equal(roleRequiresMfa('SUPER_ADMIN'), true);
    assert.equal(roleRequiresMfa('EDITOR'), true);
    assert.equal(roleRequiresMfa('JOURNALIST'), false);
  });

  it('limits journalists to their own or assigned drafts', () => {
    const draft = { ownerId: 'u1', assignees: ['u2'], versions: { en: { status: 'draft' }, bn: { status: 'ready' } } };
    assert.equal(journalistMayEdit('u1', draft), true);
    assert.equal(journalistMayEdit('u2', draft), true);
    assert.equal(journalistMayEdit('u3', draft), false);
    assert.equal(journalistMayEdit('u1', { ...draft, versions: { en: { status: 'published' } } }), false);
    assert.equal(journalistMayEdit('u1', { versions: { en: { status: 'draft' } } }), false, 'unowned legacy stories');
  });

  it('lets journalists correct stories sent back, but never scheduled, published or archived ones', () => {
    const story = (status: string) => ({ ownerId: 'u1', versions: { en: { status } } });
    assert.equal(journalistMayEdit('u1', story('changes_requested')), true);
    for (const status of ['scheduled', 'published', 'archived']) assert.equal(journalistMayEdit('u1', story(status)), false, status);
    assert.equal(journalistMayEdit('u1', { ownerId: 'u1', versions: { en: { status: 'changes_requested' }, bn: { status: 'published' } } }), false);
  });

  it('allows review history and notifications to every role, and publishing only to editors', () => {
    for (const role of ['SUPER_ADMIN', 'EDITOR', 'JOURNALIST'] as const) {
      assert.equal(methodAllowed(role, 'listRevisions'), true);
      assert.equal(methodAllowed(role, 'listNotifications'), true);
    }
    assert.equal(can('JOURNALIST', 'article.publish'), false);
    assert.equal(methodAllowed('JOURNALIST', 'listQueue'), false);
  });
});

describe('configuration', () => {
  const base = { STAFF_KEY_PEPPER: 'p'.repeat(40), MFA_ENCRYPTION_KEY: KEY, AUTH_ORIGIN: 'https://www.nextnews.online/path' };

  it('defaults to legacy mode and validates secrets', () => {
    const config = readStaffConfig({ ...base });
    assert.equal(config.mode, 'legacy');
    assert.equal(config.ready, true);
    assert.equal(config.origin, 'https://www.nextnews.online');
    const broken = readStaffConfig({ STAFF_AUTH_MODE: 'staff', STAFF_KEY_PEPPER: 'short', MFA_ENCRYPTION_KEY: 'abc', AUTH_ORIGIN: 'http://evil.example' });
    assert.equal(broken.ready, false);
    assert.equal(broken.problems.length >= 3, true);
  });

  it('ignores stray whitespace around secrets, such as a CR from a CRLF env file', () => {
    const clean = readStaffConfig({ ...base });
    const crlf = readStaffConfig({ ...base, STAFF_KEY_PEPPER: `${base.STAFF_KEY_PEPPER}\r`, MFA_ENCRYPTION_KEY: `${KEY}\r\n` });
    assert.equal(crlf.pepper, clean.pepper);
    assert.equal(crlf.mfaKey, clean.mfaKey);
  });

  it('uses the platform branch URL on previews only', () => {
    const preview = readStaffConfig({ STAFF_KEY_PEPPER: 'p'.repeat(40), MFA_ENCRYPTION_KEY: KEY, VERCEL_ENV: 'preview', VERCEL_BRANCH_URL: 'app-git-x.vercel.app' });
    assert.equal(preview.origin, 'https://app-git-x.vercel.app');
    const prod = readStaffConfig({ STAFF_KEY_PEPPER: 'p'.repeat(40), MFA_ENCRYPTION_KEY: KEY, VERCEL_ENV: 'production', VERCEL_BRANCH_URL: 'app-git-main.vercel.app' });
    assert.equal(prod.ready, false);
  });

  it('never allows the test transport or the test mailbox in production', () => {
    const prod = readStaffConfig({ ...base, VERCEL_ENV: 'production', EMAIL_TRANSPORT: 'test', E2E_MAILBOX_SECRET: 'm'.repeat(40) });
    assert.equal(prod.email.transport, 'disabled');
    assert.equal(prod.mailboxSecret, '');
    const preview = readStaffConfig({ ...base, VERCEL_ENV: 'preview', EMAIL_TRANSPORT: 'test', E2E_MAILBOX_SECRET: 'm'.repeat(40) });
    assert.equal(preview.email.transport, 'test');
    assert.equal(preview.mailboxSecret.length, 40);
  });

  it('rejects malformed Resend keys and restricts preview recipients', () => {
    assert.equal(readStaffConfig({ ...base, EMAIL_TRANSPORT: 'resend', RESEND_API_KEY: 'nope' }).email.transport, 'disabled');
    const preview = readStaffConfig({ ...base, VERCEL_ENV: 'preview', EMAIL_ALLOWED_RECIPIENTS: 'qa@example.com, @test.example' });
    assert.equal(recipientAllowed(preview, 'qa@example.com'), true);
    assert.equal(recipientAllowed(preview, 'x@test.example'), true);
    assert.equal(recipientAllowed(preview, 'real.staff@gmail.com'), false);
    assert.equal(recipientAllowed(readStaffConfig({ ...base, VERCEL_ENV: 'production' }), 'real.staff@gmail.com'), true);
  });
});

describe('client info', () => {
  it('masks addresses and reduces user agents', () => {
    assert.equal(maskIp('203.0.113.77'), '203.0.113.x');
    assert.equal(maskIp('2001:db8:1:2:3::1'), '2001:db8:1:…');
    assert.equal(shortAgent('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0'), 'Chrome on Windows');
    assert.equal(shortAgent(null), 'Unknown client');
  });
});
