/**
 * Lays stories out on a 1000 × 1500 page (pure; text widths come from a `Measure`). The website and the PDF both draw the
 * result as it is, so they show the same lines. Space that the stories cannot fill goes to larger pictures, the story's
 * own summary and slightly larger text, and after that it stays empty: text is never repeated.
 */
import type { Lang } from '../admin/types.ts';
import { PAGE_ROOM, PAGE_KINDS, type PageKind } from './pages.ts';
import type { PageCheck, PageLayout, PaperStory, PlacedStory, TextBlock } from './types.ts';

export const PAGE_W = 1000;
export const PAGE_H = 1500;
export const MARGIN_X = 36;
const BOTTOM = 1474;
/** Top of the stories: below the masthead on the front page, below the page name elsewhere. */
export const CONTENT_TOP = { front: 212, inner: 96 };
const GAP = 18;
const INNER = 9;

export type Face = 'headline' | 'body';
export interface Measure { (text: string, face: Face): number }

type Size = 'big' | 'mid' | 'std';
const HEADLINE: Record<Lang, Record<Size, number>> = { en: { big: 56, mid: 34, std: 25 }, bn: { big: 43, mid: 28, std: 21.5 } };
const HEADLINE_LH: Record<Lang, number> = { en: 1.06, bn: 1.32 };
const HEADLINE_LINES: Record<Size, number> = { big: 4, mid: 4, std: 5 };
const BODY: Record<Lang, { size: number; lh: number }> = { en: { size: 13.2, lh: 1.42 }, bn: { size: 12.8, lh: 1.62 } };
const DECK: Record<Lang, { size: number; lh: number }> = { en: { size: 17, lh: 1.32 }, bn: { size: 15.5, lh: 1.55 } };
/** A justified line may stretch its spaces to at most this many times their natural width. */
const LOOSEST = 2.6;

interface Slot {
  x: number; y: number; w: number; h: number;
  size: Size;
  cols: number;
  /** Picture height, or its width when it stands beside the text. */
  image?: number;
  place?: 'top' | 'mid' | 'side';
  ruleLeft?: boolean;
  ruleTop?: boolean;
}

/** Slots for `n` stories in order of importance. `t` is the share of the height for the top row, `s` for upper stacked stories. */
export function template(kind: PageKind, n: number, t: number, s: number): Slot[] {
  const x0 = MARGIN_X;
  const W = PAGE_W - 2 * MARGIN_X;
  const top = kind === 'front' ? CONTENT_TOP.front : CONTENT_TOP.inner;
  const H = BOTTOM - top;
  const grid = kind === 'front' ? 4 : 3;
  const colW = (W - (grid - 1) * GAP) / grid;
  const span = (k: number) => k * colW + (k - 1) * GAP;
  const at = (c: number) => x0 + c * (colW + GAP);
  if (n <= 0) return [];
  if (n === 1) return [{ x: x0, y: top, w: W, h: H, size: 'big', image: 520, place: 'mid', cols: grid }];
  const rows = n === 3 && kind !== 'b' ? 1 : t;
  const h1 = rows === 1 ? H : Math.round((H - GAP) * rows);
  const y2 = top + h1 + GAP;
  const h2 = H - h1 - GAP;
  const stack = (c: number, k: number, y: number, h: number, images: [number, number], ruleTop: boolean): Slot[] => {
    const a = Math.round((h - GAP) * s);
    return [
      { x: at(c), y, w: span(k), h: a, size: 'std', cols: 1, image: images[0] || undefined, place: 'top', ruleLeft: true, ruleTop },
      { x: at(c), y: y + a + GAP, w: span(k), h: h - a - GAP, size: 'std', cols: 1, image: images[1] || undefined, place: 'top', ruleLeft: true, ruleTop: true },
    ];
  };
  if (kind === 'b') {
    const lead: Slot = { x: x0, y: top, w: W, h: h1, size: 'big', image: Math.round(W * 0.51), place: 'side', cols: 2 };
    if (n === 2) return [lead, { x: x0, y: y2, w: W, h: h2, size: 'mid', image: 200, place: 'top', cols: 3, ruleTop: true }];
    if (n === 3) {
      const half = (W - GAP) / 2;
      return [lead, ...[0, 1].map((i): Slot => ({ x: x0 + i * (half + GAP), y: y2, w: half, h: h2, size: 'mid', image: 190, place: 'top', cols: 2, ruleTop: true, ruleLeft: i > 0 }))];
    }
    const pair = [0, 1].map((i): Slot => ({ x: at(i), y: y2, w: colW, h: h2, size: 'std', image: 140, place: 'top', cols: 1, ruleTop: true, ruleLeft: i > 0 }));
    if (n === 4) return [lead, ...pair, { ...pair[1]!, x: at(2) }];
    return [lead, ...pair, ...stack(2, 1, y2, h2, [0, 0], true)];
  }
  if (n === 2) return [
    { x: x0, y: top, w: W, h: h1, size: 'big', image: 340, place: 'mid', cols: grid },
    { x: x0, y: y2, w: W, h: h2, size: 'mid', image: 200, place: 'top', cols: grid, ruleTop: true },
  ];
  const wide = grid - 1;
  const lead: Slot = { x: x0, y: top, w: span(wide), h: h1, size: 'big', image: kind === 'front' ? 260 : 300, place: 'mid', cols: wide };
  const side = stack(wide, 1, top, h1, kind === 'front' ? [110, 0] : [120, 0], false);
  const upper = [lead, ...side];
  if (n === 3) return upper;
  const second = (k: number, size: Size = 'mid'): Slot => ({ x: x0, y: y2, w: span(k), h: h2, size, image: kind === 'front' ? 170 : 150, place: 'top', cols: k, ruleTop: true });
  if (n === 4) return [...upper, second(grid)];
  if (kind === 'front' && n === 5) return [...upper, second(2), { ...second(2), x: at(2), ruleLeft: true }];
  const last = (c: number, image?: number): Slot => ({ x: at(c), y: y2, w: colW, h: h2, size: 'std', cols: 1, image, place: 'top', ruleTop: true, ruleLeft: true });
  return kind === 'front' ? [...upper, second(2), last(2), last(3, 90)] : [...upper, second(2), last(2, 140)];
}

interface Broken { breaks: number[]; widest: number }

export function createLayout(measure: Measure, lang: Lang) {
  const widths = new Map<string, number>();
  const width = (word: string, face: Face) => {
    const key = (face === 'body' ? 'b' : 'h') + word;
    let w = widths.get(key);
    if (w === undefined) widths.set(key, (w = measure(word, face)));
    return w;
  };
  const broken = new Map<string, Broken>();

  /** Greedy line breaking. Offsets mark where each line ends; the space after it is dropped when drawn. */
  function breakText(text: string, face: Face, size: number, w: number, indent = 0): Broken {
    const key = `${face}|${size}|${w}|${indent}|${text}`;
    const known = broken.get(key);
    if (known) return known;
    const space = width(' ', face) * size;
    const breaks: number[] = [];
    let line = indent;
    let natural = 0;
    let gaps = 0;
    let end = 0;
    let widest = 0;
    let started = false;
    for (const match of text.matchAll(/\S+/g)) {
      const word = width(match[0], face) * size;
      widest = Math.max(widest, word);
      if (started && line + space + word > w) {
        const loose = !gaps || (w - natural) / gaps > space * (LOOSEST - 1);
        breaks.push(loose ? -end : end);
        line = word; natural = word; gaps = 0;
      } else {
        line += (started ? space : 0) + word;
        natural = line;
        if (started) gaps += 1;
      }
      started = true;
      end = match.index + match[0].length;
    }
    if (started) breaks.push(end);
    const result = { breaks, widest };
    broken.set(key, result);
    return result;
  }

  const indentFor = (i: number, size: number) => (i ? size : 0);

  function bodyBreaks(story: PaperStory, size: number, w: number): { breaks: number[][]; lines: number } {
    const breaks = story.paragraphs.map((p, i) => breakText(p, 'body', size, w, indentFor(i, size)).breaks);
    return { breaks, lines: breaks.reduce((n, b) => n + b.length, 0) };
  }

  interface Fitted { placed: PlacedStory; blank: number; cut: number; overflow?: string }

  function fit(slot: Slot, story: PaperStory): Fitted {
    const left = slot.ruleLeft ? 16 : 0;
    const up = slot.ruleTop ? 14 : 0;
    const side = slot.place === 'side' && story.image && slot.image;
    const sideW = side ? slot.image! + GAP : 0;
    const x = slot.x + left + sideW;
    const w = slot.w - left - sideW;
    const y = slot.y + up;
    const h = slot.h - up;

    // Headline: the largest size at which it takes a sensible number of lines and no word is wider than the story.
    let size = HEADLINE[lang][slot.size];
    const least = size * 0.62;
    let head = breakText(story.headline, 'headline', size, w);
    while ((head.breaks.length > HEADLINE_LINES[slot.size] || head.widest > w) && size > least) {
      size = Math.round((size - 1) * 10) / 10;
      head = breakText(story.headline, 'headline', size, w);
    }
    const headLh = size * HEADLINE_LH[lang];
    const headH = head.breaks.length * headLh;
    let overflow = head.widest > w || head.breaks.length > HEADLINE_LINES[slot.size] + 1 ? 'The headline is too long for this space.' : undefined;

    const cols = slot.cols;
    const colW = (w - (cols - 1) * GAP) / cols;
    const stacked = Boolean(story.image && slot.image && !side);
    let imageH = stacked ? Math.min(slot.image!, h * 0.45) : 0;
    const most = w * (slot.size === 'std' ? 0.8 : 0.72);
    let bodySize = BODY[lang].size;
    let lh = bodySize * BODY[lang].lh;
    const room = (image: number, deck: number) => h - headH - INNER - (image ? image + INNER : 0) - (deck ? deck + INNER : 0);
    let text = bodyBreaks(story, bodySize, colW);
    let deck: { lines: Broken; height: number } | undefined;
    const need = () => Math.ceil(text.lines / cols) * lh;
    let spare = room(imageH, 0) - need();
    if (spare > 0 && story.excerpt && story.excerpt !== story.paragraphs[0]) {
      const d = DECK[lang];
      const lines = breakText(story.excerpt, 'body', d.size, w);
      const height = lines.breaks.length * d.size * d.lh;
      if (height + INNER <= spare || !text.lines) deck = { lines, height };
    }
    spare = room(imageH, deck?.height ?? 0) - need();
    if (stacked && spare > 0) {
      imageH = Math.max(imageH, Math.min(most, imageH + spare));
      spare = room(imageH, deck?.height ?? 0) - need();
    }
    // Then larger text, up to a quarter.
    for (let scale = 1.05; spare > lh * 2 && text.lines && scale <= 1.26; scale += 0.05) {
      const s = Math.round(BODY[lang].size * scale * 10) / 10;
      const trial = bodyBreaks(story, s, colW);
      const height = Math.ceil(trial.lines / cols) * s * BODY[lang].lh;
      const rest = room(imageH, deck?.height ?? 0) - height;
      if (rest < 0) break;
      bodySize = s; lh = s * BODY[lang].lh; text = trial; spare = rest;
    }

    let cy = y;
    let image: PlacedStory['image'];
    const picture = () => { image = { x, y: cy, w, h: imageH }; cy += imageH + INNER; };
    if (stacked && slot.place === 'top') picture();
    const headline: TextBlock = { x, y: cy, w, size, lh: headLh, breaks: head.breaks };
    cy += headH + INNER;
    if (stacked && slot.place === 'mid') picture();
    if (side) image = { x: slot.x + left, y, w: slot.image!, h };
    let deckBlock: TextBlock | undefined;
    if (deck) {
      deckBlock = { x, y: cy, w, size: DECK[lang].size, lh: DECK[lang].size * DECK[lang].lh, breaks: deck.lines.breaks };
      cy += deck.height + INNER;
    }
    const perColumn = Math.max(0, Math.floor((y + h - cy + 0.5) / lh));
    if (perColumn < 2 && text.lines > perColumn * cols && !overflow) overflow = 'There is no room for the text of this story.';
    const total = perColumn * cols;
    const cut = text.lines > total;
    const shown = cut ? Math.max(0, total - 1) : text.lines;
    // Cut text fills every column; text that fits is spread evenly.
    const each = cut ? perColumn : Math.ceil(shown / cols);
    const counts = Array.from({ length: cols }, (_, i) => Math.max(0, Math.min(each, shown - i * each)));
    let keep = shown;
    const breaks = text.breaks.flatMap((b) => { const part = b.slice(0, keep); keep -= part.length; return part.length ? [part] : []; });
    const lastColumn = x + (cols - 1) * (colW + GAP);
    const used = cut ? total : each * cols;
    return {
      placed: {
        id: story.id, x: slot.x, y: slot.y, w: slot.w, h: slot.h, ...(slot.ruleLeft ? { ruleLeft: true } : {}), ...(slot.ruleTop ? { ruleTop: true } : {}),
        headline, ...(image ? { image } : {}), ...(deckBlock ? { deck: deckBlock } : {}),
        body: { x, y: cy, colW, gap: GAP, size: bodySize, lh, cols: counts, breaks, ...(cut && perColumn ? { more: { x: lastColumn, y: cy + (perColumn - 1) * lh } } : {}) },
      },
      blank: Math.max(0, total - used) * lh * colW,
      cut: cut ? (text.lines - shown) / text.lines : 0,
      overflow,
    };
  }

  /** The best arrangement for these stories, trying several row heights. */
  return function layoutPage(page: number, stories: PaperStory[]): { layout: PageLayout; checks: PageCheck[] } {
    const kind = PAGE_KINDS[page]!;
    const checks: PageCheck[] = [];
    if (!stories.length) return { layout: { stories: [] }, checks: [{ level: 'blocker', text: 'This page has no stories.' }] };
    let best: { fitted: Fitted[]; score: number } | undefined;
    for (const t of [0.38, 0.42, 0.46, 0.5, 0.54, 0.58, 0.62, 0.66]) {
      for (const s of [0.36, 0.43, 0.5, 0.57, 0.64]) {
        const fitted = template(kind, stories.length, t, s).map((slot, i) => fit(slot, stories[i]!));
        const score = fitted.reduce((sum, f) => sum + f.blank + f.cut * 40_000 + (f.overflow ? 1e7 : 0), 0) + Math.abs(t - 0.48) * 20_000 + Math.abs(s - 0.5) * 8_000;
        if (!best || score < best.score) best = { fitted, score };
      }
    }
    const { fitted } = best!;
    const name = (story: PaperStory) => `“${story.headline.length > 60 ? `${story.headline.slice(0, 57)}…` : story.headline}”`;
    fitted.forEach((f, i) => {
      const story = stories[i]!;
      if (f.overflow) checks.push({ level: 'blocker', text: `${name(story)}: ${f.overflow} Shorten the headline or move the story.` });
      if (!story.paragraphs.length) checks.push({ level: 'notice', text: `${name(story)} has no text to print.` });
      else if (f.cut > 0) checks.push({ level: 'notice', text: `${name(story)} is longer than its space. The page points readers to the full story online.` });
      if (!story.image && i === 0) checks.push({ level: 'notice', text: `The lead story ${name(story)} has no picture.` });
    });
    const blank = fitted.reduce((sum, f) => sum + f.blank, 0) / (PAGE_W * PAGE_H);
    if (stories.length < PAGE_ROOM[page]!) checks.push({ level: 'notice', text: `${stories.length} of ${PAGE_ROOM[page]} story places are used.` });
    if (blank > 0.08) checks.push({ level: 'notice', text: `About ${Math.round(blank * 100)}% of the page is empty because the stories are short.` });
    return { layout: { stories: fitted.map((f) => f.placed) }, checks };
  };
}
