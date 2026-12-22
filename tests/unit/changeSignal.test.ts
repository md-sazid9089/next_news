import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { announceChange, changeToken, trustMs } from '../../src/cms/changeSignal.ts';

describe('change signal', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'tnn-signal-'));
  after(() => rmSync(dir, { recursive: true, force: true }));

  it('keeps one token until a write is announced', () => {
    const file = path.join(dir, 'cache', 'records-changed');
    const first = changeToken(file);
    assert.ok(first, 'the first read creates the file');
    assert.equal(changeToken(file), first);
    assert.equal(announceChange(file), true);
    assert.notEqual(changeToken(file), first);
  });

  it('is unknown while the file is being replaced or cannot be written, so the database is asked', () => {
    const empty = path.join(dir, 'empty');
    writeFileSync(empty, '');
    assert.equal(changeToken(empty), null);
    assert.equal(changeToken(path.join(empty, 'inside-a-file')), null);
    assert.equal(announceChange(path.join(empty, 'inside-a-file')), false);
  });

  it('is trusted for an hour on one host, never on Vercel, and can be switched off', () => {
    assert.equal(trustMs({}), 3_600_000);
    assert.equal(trustMs({ VERCEL: '1' }), 0);
    assert.equal(trustMs({ TNN_RECORDS_TRUST_SECONDS: '0' }), 0);
    assert.equal(trustMs({ TNN_RECORDS_TRUST_SECONDS: '600' }), 600_000);
    assert.equal(trustMs({ TNN_RECORDS_TRUST_SECONDS: 'often' }), 0);
  });
});
