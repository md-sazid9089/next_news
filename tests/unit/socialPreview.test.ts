import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { forgetPreviews, prune, socialPreview } from '../../src/lib/socialPreview.ts';

describe('social preview pictures', () => {
  let dir = '';
  beforeEach(async () => { dir = await mkdtemp(path.join(tmpdir(), 'tnn-og-')); });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  const source = (answer: () => Response) => {
    const calls: string[] = [];
    const get = (async (url: string) => { calls.push(url); return answer(); }) as unknown as typeof fetch;
    return { calls, get };
  };
  const jpeg = (size = 500) => new Response(new Uint8Array(size).fill(1), { headers: { 'content-type': 'image/jpeg' } });

  it('asks Cloudinary once for many visits, together or one after the other', async () => {
    const { calls, get } = source(jpeg);
    const url = 'https://res.cloudinary.com/x/v1/a';
    const seen = await Promise.all(Array.from({ length: 50 }, () => socialPreview('cl-a', url, dir, get)));
    for (let i = 0; i < 50; i += 1) seen.push(await socialPreview('cl-a', url, dir, get));
    assert.ok(seen.every((b) => b?.length === 500));
    assert.equal(calls.length, 1);
    assert.match((await readdir(dir)).join(), /^cl-a-[0-9a-f]{40}\.jpg$/);
  });

  it('fetches a new version or crop, and drops the old one of that photo only', async () => {
    const { calls, get } = source(jpeg);
    await socialPreview('cl-b', 'https://res.cloudinary.com/x/v1/b', dir, get);
    await socialPreview('cl-a', 'https://res.cloudinary.com/x/v2/a', dir, get);
    await socialPreview('cl-a', 'https://res.cloudinary.com/x/v3/a', dir, get);
    assert.equal(calls.length, 3);
    assert.deepEqual((await readdir(dir)).map((n) => n.slice(0, 4)).sort(), ['cl-a', 'cl-b']);
  });

  it('removes the stored picture of a deleted photo', async () => {
    const { get } = source(jpeg);
    await socialPreview('cl-a', 'https://res.cloudinary.com/x/v1/a', dir, get);
    await socialPreview('cl-b', 'https://res.cloudinary.com/x/v1/b', dir, get);
    await forgetPreviews('cl-a', dir);
    assert.deepEqual((await readdir(dir)).map((n) => n.slice(0, 4)), ['cl-b']);
    await forgetPreviews('cl-a', path.join(dir, 'missing'));
  });

  it('stays within its limits, oldest first, and clears abandoned halves', async () => {
    const at = (minutes: number) => new Date(Date.now() - minutes * 60_000);
    for (let i = 0; i < 6; i += 1) {
      const file = path.join(dir, `cl-${i}-x.jpg`);
      await writeFile(file, new Uint8Array(100));
      await utimes(file, at(i), at(i));
    }
    for (const [name, minutes] of [['old.part', 30], ['new.part', 1]] as const) {
      await writeFile(path.join(dir, name), 'x');
      await utimes(path.join(dir, name), at(minutes), at(minutes));
    }
    await prune(dir, { files: 4, bytes: 10_000 });
    assert.deepEqual((await readdir(dir)).sort(), ['cl-0-x.jpg', 'cl-1-x.jpg', 'cl-2-x.jpg', 'cl-3-x.jpg', 'new.part']);
    await prune(dir, { files: 100, bytes: 250 });
    assert.deepEqual((await readdir(dir)).sort(), ['cl-0-x.jpg', 'cl-1-x.jpg', 'new.part']);
  });

  it('reports failures, other file types and oversized files as unavailable, without asking again at once', async () => {
    const cases = { gone: () => new Response('no', { status: 404 }), html: () => new Response('<p>', { headers: { 'content-type': 'text/html' } }), huge: () => jpeg(2 * 1024 * 1024 + 1) };
    for (const [name, answer] of Object.entries(cases)) {
      const { calls, get } = source(answer);
      for (let i = 0; i < 2; i += 1) assert.equal(await socialPreview('cl-c', `https://res.cloudinary.com/x/v1/${name}`, dir, get), null);
      assert.equal(calls.length, 1);
    }
    assert.deepEqual(await readdir(dir), []);
  });

  it('still answers when the disk cannot be written', async () => {
    const { get } = source(jpeg);
    const blocked = path.join(dir, 'file');
    await writeFile(blocked, 'x');
    assert.equal((await socialPreview('cl-d', 'https://res.cloudinary.com/x/v1/d', blocked, get))?.length, 500);
  });
});
