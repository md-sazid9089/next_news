import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanPhone } from '../../src/lib/adPlacements.ts';
import { addDays, countByDay, dhakaDay, isDay, matchesHeadline, pageNumbers } from '../../src/lib/archive.ts';
import { PAGE_COUNT, PAGE_ROOM, autofill, pageFor, validPages, type Pickable } from '../../src/epaper/pages.ts';
import { createLayout } from '../../src/epaper/layout.ts';
import { blockLines, bodyColumns } from '../../src/epaper/lines.ts';
import { paragraphsOf } from '../../src/epaper/text.ts';

test('archive days follow Asia/Dhaka and reject impossible dates', () => {
  assert.equal(dhakaDay('2026-12-03T18:00:00.000Z'), '2026-12-04');
  assert.equal(dhakaDay('2026-12-03T17:59:59.000Z'), '2026-12-03');
  assert.equal(isDay('2026-02-30'), false);
  assert.equal(isDay('2028-02-29'), true);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.deepEqual(countByDay([{ publishedAt: '2026-12-03T18:00:00Z' }, { publishedAt: '2026-12-04T10:00:00Z' }]), { '2026-12-04': 2 });
  assert.ok(pageNumbers(5, 20).includes(5));
  assert.equal(matchesHeadline({ headline: 'Padma river levels rise' }, 'RIVER padma'), true);
});

const story = (id: string, category: string, day = '2026-12-04', district = false): Pickable => ({ id, category, publishedAt: `${day}T06:00:00.000Z`, district, hasText: true });

test('automatic pages never repeat a story, never borrow from another section and stay short when there is too little', () => {
  const stories = [
    ...Array.from({ length: 12 }, (_, i) => story(`n${i}`, 'news')), ...Array.from({ length: 4 }, (_, i) => story(`d${i}`, 'news', '2026-12-04', true)),
    ...Array.from({ length: 7 }, (_, i) => story(`s${i}`, 'sports')), story('b0', 'business'), story('old', 'culture', '2026-11-01'), story('used', 'culture'), { ...story('empty', 'culture'), hasText: false },
  ];
  const pages = autofill(stories, '2026-12-04', { lead: 'n3', used: new Set(['used']) });
  assert.equal(pages.length, PAGE_COUNT);
  assert.equal(pages[0]![0], 'n3');
  assert.ok(validPages(pages));
  assert.equal(new Set(pages.flat()).size, pages.flat().length);
  assert.deepEqual(pages[6], [], 'old, used and empty stories are not taken');
  const byId = new Map(stories.map((s) => [s.id, s]));
  pages.forEach((ids, page) => {
    assert.ok(ids.length <= PAGE_ROOM[page]!);
    if (page) for (const id of ids) assert.equal(pageFor(byId.get(id)!), page);
  });
  assert.equal(validPages([['a'], ['a'], [], [], [], [], [], []]), false);
});

test('the page layout keeps every story inside the sheet and its text in order', () => {
  // A fixed-width stand-in for the real font metrics.
  const layout = createLayout((text) => text.length * 0.5, 'en');
  const text = 'The river rose again on Thursday and families moved to the school on the embankment before dark. '.repeat(12).trim();
  const list = Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, section: 'News', headline: `Families move as the river rises again ${i}`, excerpt: 'Short summary.', paragraphs: [text, text, text], href: '/x' }));
  const { layout: page } = layout(1, list);
  assert.equal(page.stories.length, 5);
  for (const p of page.stories) {
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= 1000 && p.y + p.h <= 1500);
    const s = list.find((x) => x.id === p.id)!;
    assert.equal(blockLines(s.headline, p.headline).join(' ').replace(/\s+/g, ' ').trim(), s.headline);
    const printed = JSON.stringify(bodyColumns(s.paragraphs, p.body));
    assert.ok(printed.includes('The river rose'));
  }
  const empty = layout(1, []);
  assert.ok(empty.checks.length > 0, 'an empty page is reported');
});

test('story text keeps paragraphs and drops markup', () => {
  assert.deepEqual(paragraphsOf('<p>One &amp; <strong>two</strong></p><script>x</script><p>তিন</p>'), ['One & two', 'তিন']);
});

test('phone numbers are accepted with Bangla digits and separators only', () => {
  assert.equal(cleanPhone('০১৭১২-৩৪৫ ৬৭৮'), '01712345678');
  assert.equal(cleanPhone('+880 1712 345678'), '+8801712345678');
  assert.equal(cleanPhone('01712'), '');
  assert.equal(cleanPhone('a@b.co'), '');
});
