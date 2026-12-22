import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { socialPreview } from '../../src/lib/socialPreview.ts';

describe('social preview pictures', () => {
  let dir = '';
  before(async () => { dir = await mkdtemp(path.join(tmpdir(), 'tnn-og-')); });
  after(() => rm(dir, { recursive: true, force: true }));

  const source = (answer: () => Response) => {
    const calls: string[] = [];
    const get = (async (url: string) => { calls.push(url); return answer(); }) as unknown as typeof fetch;
    return { calls, get };
  };
  const jpeg = () => new Response(new Uint8Array(500).fill(1), { headers: { 'content-type': 'image/jpeg' } });

  it('asks Cloudinary once for many visits, together or one after the other', async () => {
    const { calls, get } = source(jpeg);
    const url = 'https://res.cloudinary.com/x/v1/a';
    const first = await Promise.all(Array.from({ length: 50 }, () => socialPreview(url, dir, get)));
    for (let i = 0; i < 50; i += 1) first.push(await socialPreview(url, dir, get));
    assert.ok(first.every((b) => b?.length === 500));
    assert.equal(calls.length, 1);
    assert.ok((await readdir(dir)).every((f) => /^[0-9a-f]{40}\.jpg$/.test(f)));
  });

  it('fetches again when the version or crop, and so the address, changes', async () => {
    const { calls, get } = source(jpeg);
    await socialPreview('https://res.cloudinary.com/x/v2/a', dir, get);
    await socialPreview('https://res.cloudinary.com/x/v3/a', dir, get);
    assert.equal(calls.length, 2);
  });

  it('reports failures and other file types as unavailable, without asking again at once', async () => {
    for (const [name, answer] of [['gone', () => new Response('no', { status: 404 })], ['html', () => new Response('<p>', { headers: { 'content-type': 'text/html' } })]] as const) {
      const { calls, get } = source(answer);
      assert.equal(await socialPreview(`https://res.cloudinary.com/x/v1/${name}`, dir, get), null);
      assert.equal(await socialPreview(`https://res.cloudinary.com/x/v1/${name}`, dir, get), null);
      assert.equal(calls.length, 1);
    }
  });
});
