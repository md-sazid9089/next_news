/**
 * Batched newsroom writes against a disposable PostgreSQL database (never production):
 *   DATABASE_URL=<throwaway db whose name contains auth_test> payload run tests/integration/newsroom-writes.ts
 */
import assert from 'node:assert/strict';
import { createSeed } from '../../src/admin/data/seed';
import type { AdminArticle } from '../../src/admin/types';
import { withWriteLock } from '../../src/cms/client';
import { runNewsroom, type NewsroomActor } from '../../src/cms/newsroom';
import { seedDatabase, writeRows } from '../../src/cms/store';
import { isProductionDeployment } from '../../src/staff/config';
import { q } from '../../src/staff/db';

const url = process.env.DATABASE_URL ?? '';
if (isProductionDeployment() || /neon\.tech|vercel/i.test(url) || !/auth_test/.test(url)) {
  console.error('Refusing to run: integration tests need a disposable database whose name contains "auth_test".');
  process.exit(1);
}

let passed = 0;
let failed = 0;
async function check(name: string, work: () => Promise<void>) {
  try { await work(); passed += 1; console.log(`  ✔ ${name}`); } catch (error) { failed += 1; console.log(`  ✖ ${name}\n    ${error instanceof Error ? error.message : String(error)}`); }
}
interface Stored { key: string; position: string; data: { n?: number }; updated_at: Date; created_at: Date }
const stored = (like: string) => q<Stored>('select key, position, data, updated_at, created_at from records where key like $1 order by key', [like]);
const row = (key: string, n: number, position = 1) => ({ key, kind: 'revision' as const, position, data: { n } });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

await seedDatabase(createSeed());

await check('a batch is stored whole, across the 50-record boundary', async () => {
  await withWriteLock(() => writeRows(Array.from({ length: 120 }, (_, i) => row(`t1:${i}`, i))));
  assert.equal((await stored('t1:%')).length, 120);
});
await check('a failure after a batch leaves nothing of it', async () => {
  await assert.rejects(withWriteLock(async () => { await writeRows([row('t1:0', 999), row('t2:new', 1)]); throw new Error('stop'); }), /stop/);
  assert.equal((await stored('t2:%')).length, 0);
  assert.equal((await stored('t1:0'))[0]!.data.n, 0);
});
await check('a statement the database refuses undoes the earlier ones', async () => {
  await assert.rejects(withWriteLock(async () => { await writeRows([row('t3:a', 1)]); await writeRows([{ ...row('t3:b', 1), kind: null as never }]); }));
  assert.equal((await stored('t3:%')).length, 0);
  await withWriteLock(() => writeRows([row('t3:c', 1)]));
  assert.equal((await stored('t3:%')).length, 1);
});
await check('a change keeps position and creation time and moves the change time', async () => {
  await withWriteLock(() => writeRows([row('t4:a', 1, 7)]));
  const [before] = await stored('t4:a');
  await pause(20);
  await withWriteLock(() => writeRows([row('t4:a', 2, 99)]));
  const [after] = await stored('t4:a');
  assert.equal(Number(after!.position), 7);
  assert.equal(after!.data.n, 2);
  assert.equal(+new Date(after!.created_at), +new Date(before!.created_at));
  assert.ok(+new Date(after!.updated_at) > +new Date(before!.updated_at));
});
await check('a record named twice in one change keeps the last version', async () => {
  await withWriteLock(() => writeRows([row('t5:a', 1), row('t5:a', 2)]));
  assert.equal((await stored('t5:a'))[0]!.data.n, 2);
});
await check('batches outside a write transaction are refused', async () => {
  await assert.rejects(writeRows([row('t6:a', 1)]), /withWriteLock/);
});

const actor: NewsroomActor = { role: 'SUPER_ADMIN', userId: null };
const run = <T,>(method: string, ...args: unknown[]) => runNewsroom(method as never, args, actor, { publicChange: false }) as Promise<T>;
const now = new Date().toISOString();
const text = (headline: string) => ({ headline, excerpt: 'x', body: '<p>x</p>', status: 'draft', updatedAt: now, seo: { metaTitle: 'x', metaDescription: 'x', slug: 'write-check', canonicalUrl: '', ogTitle: '', ogDescription: '', noIndex: false } });
const draft = { id: 'write-check', type: 'news', category: 'news', tags: [], authorId: 'desk-report', image: null, createdAt: now, updatedAt: now, origin: 'newsroom', versions: { en: text('English'), bn: text('বাংলা') } };

await check('of ten simultaneous saves of one copy exactly one wins, and its text is what is stored', async () => {
  const first = await run<AdminArticle>('saveArticle', draft, 'test');
  await pause(5);
  const results = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => {
    const copy = structuredClone(first);
    copy.versions.en!.headline = `Editor ${i}`;
    return run<AdminArticle>('saveArticle', copy, 'test');
  }));
  const won = results.filter((r) => r.status === 'fulfilled');
  assert.equal(won.length, 1);
  const kept = await run<AdminArticle>('getArticle', 'write-check');
  assert.equal(kept.versions.en!.headline, (won[0] as PromiseFulfilledResult<AdminArticle>).value.versions.en!.headline);
  assert.equal(kept.versions.bn!.headline, 'বাংলা');
});
await check('simultaneous changes to different stories are all kept', async () => {
  await Promise.all(Array.from({ length: 6 }, (_, i) => run('saveArticle', { ...structuredClone(draft), id: `parallel-${i}`, versions: { en: { ...text(`P${i}`), seo: { ...text('').seo, slug: `parallel-${i}` } } } }, 'test')));
  assert.equal((await stored('article:parallel-%')).length, 6);
});
await check('each language is published on its own, and deleting removes the story', async () => {
  await run('setVersionStatus', 'write-check', 'bn', 'published');
  const story = await run<AdminArticle>('getArticle', 'write-check');
  assert.equal(story.versions.bn!.status, 'published');
  assert.equal(story.versions.en!.status, 'draft');
  await run('deleteArticle', 'write-check');
  assert.equal((await stored('article:write-check')).length, 0);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
