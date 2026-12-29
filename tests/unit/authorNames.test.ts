import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authorInitials, authorNameProblem, cleanAuthorName, findAuthor, newAuthorId, searchAuthors } from '../../src/lib/authorNames.ts';

const list = [{ id: 'nadia-rahman', name: 'Nadia Rahman', nameBn: 'নাদিয়া রহমান' }, { id: 'desk-report', name: 'TNN Desk', nameBn: 'TNN ডেস্ক' }];

test('empty, invisible, over-long and markup-like names are refused; English and Bangla names are accepted', () => {
  for (const bad of ['', '   ', '\u200b\ufeff', '...', '123', '<b>Nadia</b>', 'a'.repeat(81)]) assert.ok(authorNameProblem(bad), JSON.stringify(bad));
  for (const good of ['Nadia Rahman', 'Md. Al-Amin', "Sinéad O'Connor", 'মোঃ সাজিদ', 'ড. মুহাম্মদ ইউনূস', 'র‍্যাচেল রহমান']) assert.equal(authorNameProblem(good), null, good);
});

test('case, spacing, Unicode form and Bangla spelling of a built-in author do not make a second author', () => {
  for (const same of ['nadia rahman', '  NADIA   Rahman ', 'Nadia\u00a0Rahman', 'নাদিয়া রহমান', 'নাদি\u09df\u09be রহমান', 'নাদি\u09af\u09bc\u09be রহমান']) assert.equal(findAuthor(list, same)?.id, 'nadia-rahman', same);
  assert.equal(findAuthor(list, 'Nadia'), undefined);
  assert.equal(findAuthor(list, ' '), undefined);
  assert.equal(cleanAuthorName('  A\t B '), 'A B');
});

test('search finds either spelling and shows everyone for empty text', () => {
  assert.deepEqual(searchAuthors(list, 'ডেস্ক').map((a) => a.id), ['desk-report']);
  assert.deepEqual(searchAuthors(list, 'RAH').map((a) => a.id), ['nadia-rahman']);
  assert.equal(searchAuthors(list, '').length, 2);
});

test('ids are URL-safe and never reuse one that is taken', () => {
  assert.equal(newAuthorId('Md. Sazid Hasan', new Set(), 'x1'), 'md-sazid-hasan');
  assert.equal(newAuthorId('Sinéad O’Connor', new Set(), 'x1'), 'sinead-oconnor');
  assert.equal(newAuthorId('Desk Report', new Set(['desk-report', 'desk-report-2']), 'x1'), 'desk-report-3');
  assert.equal(newAuthorId('মোঃ সাজিদ', new Set(), 'x1'), 'author-x1');
});

test('initials work in both scripts', () => {
  assert.equal(authorInitials('Md. Sazid Hasan'), 'MH');
  assert.equal(authorInitials('নাদিয়া রহমান'), 'নার');
});
