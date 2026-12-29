/** Unit tests for the provider-neutral deployment settings, build preflight and cache invalidation rule. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkEnvironment } from '../../scripts/preflight.ts';
import { resolveAdminBasePath } from '../../src/admin/paths.ts';
import { publicChange } from '../../src/cms/publicView.ts';
import { deployStage, indexingAllowed, isProductionStage, platformClientIp, robotsRules } from '../../src/config/deployment.ts';
import { readStaffConfig } from '../../src/staff/config.ts';

const HEX = 'a'.repeat(64);
const legacy = {
  TNN_DEPLOY_ENV: 'preview',
  TNN_ADMIN_PATH: '/desk-example-path',
  DATABASE_URL: 'postgres://example.invalid/db',
  PAYLOAD_SECRET: 'x'.repeat(40),
  TNN_ADMIN_ACCESS_KEY_SHA256: HEX,
  TNN_SUPER_ADMIN_KEY_SHA256: HEX,
  TNN_ADMIN_SESSION_SECRET: 'y'.repeat(40),
  NEXT_PUBLIC_SITE_URL: 'https://example.hostingersite.com',
  CLOUDINARY_CLOUD_NAME: 'c', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's',
};

describe('deployment stage', () => {
  it('prefers TNN_DEPLOY_ENV, then Vercel, and treats an undeclared production server as production', () => {
    assert.equal(deployStage({ TNN_DEPLOY_ENV: 'preview', VERCEL_ENV: 'production' }), 'preview');
    assert.equal(deployStage({ VERCEL_ENV: 'production' }), 'production');
    assert.equal(deployStage({ TNN_DEPLOY_ENV: 'staging' }), null);
    assert.equal(isProductionStage({ NODE_ENV: 'production' }), true);
    assert.equal(isProductionStage({ NODE_ENV: 'production', TNN_DEPLOY_ENV: 'staging' }), true);
    assert.equal(isProductionStage({ NODE_ENV: 'production', TNN_DEPLOY_ENV: 'preview' }), false);
  });

  it('never allows the test mailbox on an undeclared production server', () => {
    const env = { NODE_ENV: 'production', EMAIL_TRANSPORT: 'test', E2E_MAILBOX_SECRET: 'm'.repeat(40) };
    assert.equal(readStaffConfig(env).email.transport, 'disabled');
    assert.equal(readStaffConfig(env).mailboxSecret, '');
    assert.equal(readStaffConfig({ ...env, TNN_DEPLOY_ENV: 'preview' }).email.transport, 'test');
  });
});

describe('crawling', () => {
  const live = { TNN_DEPLOY_ENV: 'production', NEXT_PUBLIC_SITE_URL: 'https://www.example.com' };
  const blocked = [{ userAgent: '*', disallow: '/' }];
  const forAgent = (env: Record<string, string>, agent: string) => robotsRules(env).find((r) => r.userAgent.includes(agent));

  it('is open on the public site without any optional variable', () => {
    assert.equal(indexingAllowed(live), true);
    assert.equal(forAgent(live, '*')?.disallow.includes('/api/'), true);
    assert.equal(forAgent(live, '*')?.disallow.includes('/'), false);
  });

  it('keeps link previews working when the owner turns search indexing off', () => {
    const env = { ...live, TNN_ALLOW_INDEXING: 'false' };
    assert.equal(indexingAllowed(env), false);
    assert.deepEqual(forAgent(env, '*'), blocked[0]);
    assert.equal((forAgent(env, 'facebookexternalhit') as { allow?: string }).allow, '/');
  });

  it('blocks everyone on staging, undeclared servers and temporary addresses, whatever the switch says', () => {
    for (const env of [
      { ...live, TNN_DEPLOY_ENV: 'preview' },
      { NEXT_PUBLIC_SITE_URL: 'https://www.example.com' },
      { ...live, NEXT_PUBLIC_SITE_URL: 'https://example.hostingersite.com/' },
      { VERCEL_ENV: 'preview' },
    ]) {
      const on: Record<string, string | undefined> = { ...env, TNN_ALLOW_INDEXING: 'true' };
      assert.equal(indexingAllowed(on), false);
      assert.deepEqual(robotsRules(on), blocked);
    }
  });
});

describe('client address', () => {
  it('ignores forged X-Forwarded-For entries off Vercel', () => {
    assert.equal(platformClientIp(new Headers({ 'x-forwarded-for': '1.1.1.1, 203.0.113.9' }), {}), '203.0.113.9');
    assert.equal(platformClientIp(new Headers({ 'x-forwarded-for': '1.1.1.1', 'x-real-ip': '203.0.113.9' }), {}), '203.0.113.9');
    assert.equal(platformClientIp(new Headers(), {}), null);
  });
  it("uses Vercel's own header on Vercel", () => {
    assert.equal(platformClientIp(new Headers({ 'x-vercel-forwarded-for': '203.0.113.7', 'x-forwarded-for': '1.1.1.1' }), { VERCEL: '1' }), '203.0.113.7');
  });
});

describe('admin path', () => {
  it('is off in production until a private path is configured', () => {
    assert.equal(resolveAdminBasePath(undefined, 'production'), null);
    assert.equal(resolveAdminBasePath('/admin-panel', 'production'), null);
    assert.equal(resolveAdminBasePath('/desk-example-path/', 'production'), '/desk-example-path');
  });
});

describe('preflight', () => {
  it('accepts a complete shared-key preview', () => assert.deepEqual(checkEnvironment(legacy).errors, []));

  it('names the missing admin path', () => {
    const { errors } = checkEnvironment({ ...legacy, TNN_ADMIN_PATH: undefined });
    assert.equal(errors.length, 1);
    assert.match(errors[0]!, /TNN_ADMIN_PATH/);
  });

  it('refuses staff mode without its secrets, a temporary production address and an unknown stage', () => {
    assert.ok(checkEnvironment({ ...legacy, STAFF_AUTH_MODE: 'staff' }).errors.some((e: string) => e.includes('STAFF_KEY_PEPPER')));
    assert.ok(checkEnvironment({ ...legacy, TNN_DEPLOY_ENV: 'production' }).errors.some((e: string) => e.includes('temporary address')));
    assert.ok(checkEnvironment({ ...legacy, TNN_DEPLOY_ENV: 'staging' }).errors.some((e: string) => e.includes('TNN_DEPLOY_ENV')));
  });

  it('never prints a value', () => {
    const secret = 'do-not-print-me';
    const names = [...Object.keys(legacy), 'STAFF_KEY_PEPPER', 'MFA_ENCRYPTION_KEY', 'RESEND_API_KEY', 'AUTH_ORIGIN', 'AUTH_EMAIL_FROM'];
    const env = { ...Object.fromEntries(names.map((n) => [n, secret])), STAFF_AUTH_MODE: 'staff' };
    assert.ok(!JSON.stringify(checkEnvironment(env)).includes(secret));
  });
});

describe('public page invalidation', () => {
  const article = (status: string, extra: object = {}, version: object = {}) =>
    JSON.stringify({ id: 'a1', type: 'news', category: 'news', tags: [], versions: { en: { status, headline: 'H', body: '<p>x</p>', seo: { slug: 'h' }, ...version } }, ...extra });
  const changed = (before: string | undefined, after: string | undefined, key = 'article:a1') =>
    publicChange(new Map(before === undefined ? [] : [[key, before]]), new Map(after === undefined ? [] : [[key, after]]));

  it('ignores drafts, reviews, tags, media and activity', () => {
    assert.equal(changed(undefined, article('draft')), false);
    assert.equal(changed(article('draft'), article('draft', {}, { headline: 'New' })), false);
    assert.equal(changed(article('published'), article('published', { tags: ['x'] })), false);
    assert.equal(changed('{}', '{"a":1}', 'media:m1'), false);
    assert.equal(changed(undefined, '{}', 'activity:x'), false);
  });

  it('notices publishing, scheduling, editing, moving, unpublishing and deleting', () => {
    assert.equal(changed(article('draft'), article('published')), true);
    assert.equal(changed(article('draft'), article('scheduled', {}, { scheduledFor: '2030-01-01T00:00:00Z' })), true);
    assert.equal(changed(article('published'), article('published', {}, { headline: 'New' })), true);
    assert.equal(changed(article('published'), article('published', { category: 'sports' })), true);
    assert.equal(changed(article('published'), article('published', {}, { seo: { slug: 'moved' } })), true);
    assert.equal(changed(article('published'), article('published', { breaking: { active: true } })), true);
    assert.equal(changed(article('published'), article('draft')), true);
    assert.equal(changed(article('published'), undefined), true);
    assert.equal(changed('{}', '{"paused":true}', 'campaign:c1'), true);
    assert.equal(changed('{}', '{"a":1}', 'doc:settings'), true);
  });
});
