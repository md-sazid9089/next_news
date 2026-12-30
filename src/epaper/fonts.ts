/**
 * Text shaping for the e-paper (server only). HarfBuzz does the shaping, for measuring as well as for the PDF: PDFKit's
 * own shaper puts Bangla vowel signs in their word-initial form in the middle of words.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as hb from 'harfbuzzjs';
import type { Lang } from '@/admin/types';
import type { Face, Measure } from './layout';

export type FontKey = 'headline-en' | 'headline-bn' | 'body-en' | 'body-bn' | 'ui-en';

export interface ShapedGlyph { id: number; codePoints: number[]; xAdvance: number; yAdvance: number; xOffset: number; yOffset: number }
export interface Shaped { glyphs: ShapedGlyph[]; advance: number; complete: boolean }

interface LoadedFont { file: string; font: hb.Font; unitsPerEm: number; ascent: number; descent: number }
const loaded = new Map<FontKey, LoadedFont>();
let buffer: hb.Buffer | undefined;

export function loadFont(key: FontKey): LoadedFont {
  let entry = loaded.get(key);
  if (!entry) {
    const file = path.join(process.cwd(), 'public', 'epaper-fonts', `${key}.ttf`);
    const face = new hb.Face(new hb.Blob(new Uint8Array(readFileSync(file))), 0);
    const font = new hb.Font(face);
    const extents = font.hExtents();
    loaded.set(key, (entry = { file, font, unitsPerEm: face.upem, ascent: extents.ascender / face.upem, descent: -extents.descender / face.upem }));
  }
  return entry;
}

export function shape(text: string, key: FontKey): Shaped {
  const { font } = loadFont(key);
  buffer ??= new hb.Buffer();
  buffer.reset();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  hb.shape(font, buffer);
  const infos = buffer.getGlyphInfos();
  const positions = buffer.getGlyphPositions();
  const starts = [...new Set(infos.map((g) => g.cluster))].sort((a, b) => a - b);
  let advance = 0;
  let complete = true;
  const seen = new Set<number>();
  const glyphs = infos.map((g, i) => {
    const p = positions[i]!;
    advance += p.xAdvance;
    if (g.codepoint === 0) complete = false;
    // The first glyph of a cluster stands for all of its characters, so text copied from the PDF stays readable.
    const end = starts[starts.indexOf(g.cluster) + 1] ?? text.length;
    const codePoints = seen.has(g.cluster) ? [] : [...text.slice(g.cluster, end)].map((c) => c.codePointAt(0)!);
    seen.add(g.cluster);
    return { id: g.codepoint, codePoints, xAdvance: p.xAdvance, yAdvance: p.yAdvance, xOffset: p.xOffset, yOffset: p.yOffset };
  });
  return { glyphs, advance, complete };
}

const other = (lang: Lang): Lang => (lang === 'en' ? 'bn' : 'en');

/** The language's own font, unless the word needs characters that only the other language's font has. */
export function fontFor(word: string, face: Face, lang: Lang): FontKey {
  const own: FontKey = `${face}-${lang}`;
  if (shape(word, own).complete) return own;
  const second: FontKey = `${face}-${other(lang)}`;
  return shape(word, second).complete ? second : own;
}

export const measureFor = (lang: Lang): Measure => (text, face) => {
  const key = fontFor(text, face, lang);
  return shape(text, key).advance / loadFont(key).unitsPerEm;
};
