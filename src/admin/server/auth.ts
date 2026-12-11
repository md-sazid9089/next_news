import { createHash, timingSafeEqual } from 'node:crypto';
import { devMockAuthEnabled } from './config';
import { sessionSecretConfigured } from './session';

export type KeyStep = 'access' | 'super';

/**
 * Authentication adapter boundary. A real identity provider or backend can
 * implement this interface later; role-based access can extend `verifyKey`'s
 * result without changing the UI.
 */
export interface AdminAuthAdapter {
  readonly id: 'env-hash' | 'dev-mock' | 'unconfigured';
  readonly configured: boolean;
  verifyKey(step: KeyStep, candidate: string): Promise<boolean>;
}

const HEX_SHA256 = /^[a-f0-9]{64}$/i;

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function matchesHash(candidate: string, expectedHex: string): boolean {
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = sha256(candidate);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Production adapter: compares SHA-256 digests held in server-only environment variables. */
function envHashAdapter(): AdminAuthAdapter | null {
  const access = process.env.TNN_ADMIN_ACCESS_KEY_SHA256;
  const superKey = process.env.TNN_SUPER_ADMIN_KEY_SHA256;
  if (!access || !superKey || !HEX_SHA256.test(access) || !HEX_SHA256.test(superKey) || !sessionSecretConfigured()) return null;
  return {
    id: 'env-hash',
    configured: true,
    async verifyKey(step, candidate) {
      return matchesHash(candidate, step === 'access' ? access : superKey);
    },
  };
}

/** Development-only mock. Requires NODE_ENV=development and TNN_ADMIN_DEV_MOCK_AUTH=true, so it can never run in production. */
function devMockAdapter(): AdminAuthAdapter | null {
  if (!devMockAuthEnabled()) return null;
  const access = process.env.TNN_ADMIN_DEV_ACCESS_KEY;
  const superKey = process.env.TNN_ADMIN_DEV_SUPER_KEY;
  if (!access || !superKey) return null;
  return {
    id: 'dev-mock',
    configured: true,
    async verifyKey(step, candidate) {
      return matchesHash(candidate, sha256(step === 'access' ? access : superKey).toString('hex'));
    },
  };
}

const unconfigured: AdminAuthAdapter = {
  id: 'unconfigured',
  configured: false,
  async verifyKey() {
    return false;
  },
};

export function getAuthAdapter(): AdminAuthAdapter {
  return envHashAdapter() ?? devMockAdapter() ?? unconfigured;
}
