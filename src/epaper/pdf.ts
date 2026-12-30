/** Draws a finished edition as an eight-page PDF, from the same layout the website shows (server only). */
import PDFDocument from 'pdfkit';
import path from 'node:path';
import type { Lang } from '@/admin/types';
import { brand } from '@/config/brand';
import { localizeDigits } from '@/i18n/format';
import { dayDate, formatDate, formatLongDate } from '@/lib/edition';
import { fontFor, loadFont, shape, type FontKey } from './fonts';
import { MARGIN_X, PAGE_H, PAGE_W, type Face } from './layout';
import { blockLines, bodyColumns } from './lines';
import { PAGE_NAMES } from './pages';
import type { EditionData, TextBlock } from './types';

/** Tabloid, 280 × 420 mm. */
const SCALE = (280 / 25.4) * 72 / PAGE_W;
const INK = '#1b1b1b';

type EmbeddedFont = { layoutRun(text: string): unknown; font: { getGlyph(id: number, codePoints: number[]): { id: number } }; __shaped?: boolean };

export interface PdfInput extends EditionData {
  date: string;
  lang: Lang;
  /** JPEG bytes by story id, already cropped to the picture's box. */
  images: Map<string, Uint8Array>;
}

export function renderPdf({ date, lang, pages, stories, images }: PdfInput): Promise<Buffer> {
  const doc = new PDFDocument({
    size: [PAGE_W * SCALE, PAGE_H * SCALE], margin: 0, autoFirstPage: false, compress: true, lang,
    info: { Title: `The Next News, ${formatDate(dayDate(date).toISOString(), 'en')}${lang === 'bn' ? ' (Bangla)' : ''}`, Author: 'The Next News', Creator: 'The Next News', Producer: 'The Next News' },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const use = (key: FontKey, size: number) => {
    doc.font(loadFont(key).file).fontSize(size);
    const embedded = (doc as unknown as { _font: EmbeddedFont })._font;
    if (!embedded.__shaped) {
      const scale = 1000 / loadFont(key).unitsPerEm;
      embedded.layoutRun = (text) => {
        const run = shape(text, key);
        return {
          glyphs: run.glyphs.map((g) => embedded.font.getGlyph(g.id, g.codePoints)),
          positions: run.glyphs.map((g) => ({ xAdvance: g.xAdvance * scale, yAdvance: g.yAdvance * scale, xOffset: g.xOffset * scale, yOffset: g.yOffset * scale, advanceWidth: loadFont(key).font.glyphHAdvance(g.id) * scale })),
          advanceWidth: run.advance * scale,
        };
      };
      embedded.__shaped = true;
    }
  };

  const keys = new Map<string, FontKey>();
  const keyOf = (word: string, face: Face) => {
    const id = face + word;
    let key = keys.get(id);
    if (!key) keys.set(id, (key = fontFor(word, face, lang)));
    return key;
  };
  const widthOf = (word: string, key: FontKey, size: number) => (shape(word, key).advance / loadFont(key).unitsPerEm) * size;

  /** One line; `justifyTo` stretches the spaces so that it ends exactly there. */
  function line(text: string, face: Face | FontKey, size: number, x: number, top: number, lh: number, justifyTo?: number) {
    const own: FontKey = face === 'body' || face === 'headline' ? `${face}-${lang}` : face;
    const font = loadFont(own);
    const baseline = top + (lh - (font.ascent + font.descent) * size) / 2 + font.ascent * size;
    const words = text.split(' ').map((word) => { const key = face === 'body' || face === 'headline' ? keyOf(word, face) : own; return { word, key, w: widthOf(word, key, size) }; });
    const natural = widthOf(' ', own, size);
    const total = words.reduce((n, w) => n + w.w, 0);
    const space = justifyTo !== undefined && words.length > 1 ? (justifyTo - x - total) / (words.length - 1) : natural;
    let at = x;
    // Bangla glyphs do not map back to letters one by one, so each line carries its real text for search and copying.
    if (lang === 'bn') doc.markContent('Span', { actual: `${text} ` });
    words.forEach(({ word, key, w }, i) => {
      use(key, size);
      doc.text(i < words.length - 1 ? `${word} ` : word, at, baseline, { lineBreak: false, baseline: 'alphabetic' });
      at += w + space;
    });
    if (lang === 'bn') doc.endMarkedContent();
  }
  const lineWidth = (text: string, key: FontKey, size: number) => widthOf(text, key, size);
  const rule = (x1: number, y1: number, x2: number, y2: number, w: number, color: string) => doc.moveTo(x1, y1).lineTo(x2, y2).lineWidth(w).stroke(color);
  const block = (text: string, b: TextBlock, face: Face, color: string) => {
    doc.fillColor(color);
    blockLines(text, b).forEach((l, i) => line(l, face, b.size, b.x, b.y + i * b.lh, b.lh));
  };

  const label = lang === 'bn' ? 'body-bn' : 'ui-en';
  const right = PAGE_W - MARGIN_X;
  pages.forEach((page, index) => {
    doc.addPage();
    doc.scale(SCALE);
    doc.rect(0, 0, PAGE_W, PAGE_H).fill('#fdfdfb');
    doc.fillColor('#222');
    if (index === 0) {
      doc.image(path.join(process.cwd(), 'public', 'branding', 'tnn-logo-dark.png'), 220, 32, { width: 560 });
      rule(MARGIN_X, 153, right, 153, 1, '#111');
      line(formatLongDate(dayDate(date), lang), label, 13.5, MARGIN_X, 158, 21.6);
      const middle = lang === 'bn' ? 'ডিজিটাল সংস্করণ' : 'Digital edition';
      line(middle, label, 13.5, (PAGE_W - lineWidth(middle, label, 13.5)) / 2, 158, 21.6);
      const count = lang === 'bn' ? '৮ পৃষ্ঠা' : '8 pages';
      line(count, label, 13.5, right - lineWidth(count, label, 13.5), 158, 21.6);
      rule(MARGIN_X, 191.5, right, 191.5, 3, '#111');
    } else {
      line(formatDate(dayDate(date).toISOString(), lang), label, 13.5, MARGIN_X, 48, 19);
      const name = PAGE_NAMES[lang][index]!;
      doc.fillColor('#111');
      line(name, 'headline', 34, (PAGE_W - lineWidth(name, `headline-${lang}`, 34)) / 2, 32, 38);
      doc.fillColor('#222');
      const number = lang === 'bn' ? `পৃষ্ঠা ${localizeDigits(index + 1, 'bn')}` : `Page ${index + 1}`;
      line(number, label, 13.5, right - lineWidth(number, label, 13.5), 48, 19);
      rule(MARGIN_X, 79.5, right, 79.5, 3, '#111');
    }
    for (const placed of page.stories) {
      const story = stories[placed.id];
      if (!story) continue;
      if (placed.ruleLeft) rule(placed.x, placed.y, placed.x, placed.y + placed.h, 1, '#999');
      if (placed.ruleTop) rule(placed.x, placed.y, placed.x + placed.w, placed.y, 1, '#999');
      const picture = placed.image && images.get(placed.id);
      if (placed.image && picture) doc.image(Buffer.from(picture), placed.image.x, placed.image.y, { width: placed.image.w, height: placed.image.h });
      block(story.headline, placed.headline, 'headline', '#111');
      if (placed.deck) block(story.excerpt, placed.deck, 'body', '#444');
      doc.fillColor(INK);
      const { body } = placed;
      bodyColumns(story.paragraphs, body).forEach((column, c) => {
        const x = body.x + c * (body.colW + body.gap);
        column.forEach((l, i) => line(l.text, 'body', body.size, x + (l.indent ? body.size : 0), body.y + i * body.lh, body.lh, l.justify ? x + body.colW : undefined));
      });
      if (body.more) {
        doc.fillColor('#172f4e');
        const more = lang === 'bn' ? 'পুরো সংবাদ অনলাইনে' : 'Full story online';
        line(more, label, body.size * 0.92, body.more.x, body.more.y, body.lh);
        const href = `${brand.siteUrl}${lang === 'bn' ? '/bn' : ''}${story.href}`;
        doc.link(body.more.x, body.more.y, lineWidth(more, label, body.size * 0.92), body.lh, href);
      }
    }
  });
  doc.end();
  return done;
}
