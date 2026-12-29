/**
 * Rules for author names typed in the Article Editor. The browser uses them to offer "+ Add author"; the server applies
 * the same rules again before anything is stored. No local imports, so it is unit-testable.
 */

export const MAX_AUTHOR_NAME = 80;

export interface AuthorOption {
  id: string;
  name: string;
  /** The same name in the other script (Bangla for an English name, English for a Bangla one). Finds the author too. */
  otherName?: string;
  /** Added in the newsroom, so a Super Admin may set `otherName`. */
  added?: boolean;
}

/** Whether a name is written in Bangla. */
export const isBanglaName = (name: string): boolean => /\p{Script=Bengali}/u.test(name);

/** The spelling for one language site. A name known in one script only is shown on both. */
export function authorNameIn(author: Pick<AuthorOption, 'name' | 'otherName'>, lang: 'en' | 'bn'): string {
  return isBanglaName(author.name) === (lang === 'bn') ? author.name : author.otherName || author.name;
}

/** Why `other` cannot be the second spelling of `name`, or null when it can. */
export function otherNameProblem(name: string, other: string): string | null {
  const problem = authorNameProblem(other);
  if (problem) return problem;
  if (isBanglaName(name) === isBanglaName(other)) return isBanglaName(name) ? 'Write this name in English letters.' : 'Write this name in Bangla letters.';
  return null;
}

/** Zero-width spaces and text-direction marks. Joiners (U+200C, U+200D) stay: Bangla spelling uses them. */
const INVISIBLE = /[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

/** The name as it is stored: one Unicode form, single spaces, nothing invisible. */
export function cleanAuthorName(raw: string): string {
  return raw.normalize('NFC').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}

/** Why a name cannot be added, or null when it can. */
export function authorNameProblem(raw: string): string | null {
  const name = cleanAuthorName(raw);
  if (!name) return 'Type the author’s name.';
  if (name.length > MAX_AUTHOR_NAME) return `Keep author names under ${MAX_AUTHOR_NAME} characters.`;
  if (!/\p{L}/u.test(name) || !/^[\p{L}\p{M}\p{N}\u200c\u200d .,'’()&-]+$/u.test(name)) return 'Use letters, numbers, spaces and simple punctuation only.';
  return null;
}

/** Two names with the same key are the same author: letter case, spacing and invisible characters do not count. */
export function authorKey(name: string): string {
  return cleanAuthorName(name).replace(/[\u200c\u200d]/g, '').replace(/’/g, "'").toLowerCase();
}

export function findAuthor(list: readonly AuthorOption[], name: string): AuthorOption | undefined {
  const key = authorKey(name);
  return key ? list.find((a) => authorKey(a.name) === key || (a.otherName !== undefined && authorKey(a.otherName) === key)) : undefined;
}

/** Authors whose English or Bangla spelling contains the typed text; everyone when nothing is typed. */
export function searchAuthors(list: readonly AuthorOption[], text: string): AuthorOption[] {
  const key = authorKey(text);
  return list.filter((a) => authorKey(a.name).includes(key) || (a.otherName !== undefined && authorKey(a.otherName).includes(key)));
}

/** URL id of a new author: from the name when it is Latin script, otherwise `author-<token>`. Never one already taken. */
export function newAuthorId(name: string, taken: ReadonlySet<string>, token: string): string {
  const latin = cleanAuthorName(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '');
  const slug = latin.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
  const base = slug && !/[^\x00-\x7f]/.test(latin) ? slug : `author-${token}`;
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  return id;
}

/** First letters of the first and last word, for the round badge on the author page. */
export function authorInitials(name: string): string {
  const words = cleanAuthorName(name).split(' ').filter((w) => /\p{L}/u.test(w));
  const first = (word: string) => /\p{L}\p{M}*/u.exec(word)![0];
  return [words[0], words.length > 1 ? words[words.length - 1] : undefined].flatMap((w) => (w ? first(w) : [])).join('').toUpperCase();
}
