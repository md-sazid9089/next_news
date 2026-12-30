import type { PlacedStory, TextBlock } from './types';

export interface Line { text: string; justify: boolean; indent: boolean }

/** Lines of a headline or summary. */
export function blockLines(text: string, block: Pick<TextBlock, 'breaks'>): string[] {
  let from = 0;
  return block.breaks.map((b) => { const line = text.slice(from, Math.abs(b)).trim(); from = Math.abs(b); return line; });
}

/** Body lines, column by column. */
export function bodyColumns(paragraphs: string[], body: PlacedStory['body']): Line[][] {
  const lines = body.breaks.flatMap((breaks, p) => {
    const text = paragraphs[p] ?? '';
    let from = 0;
    return breaks.map((b, i): Line => {
      const end = Math.abs(b);
      const line = { text: text.slice(from, end).trim(), justify: b > 0 && end < text.length, indent: p > 0 && i === 0 };
      from = end;
      return line;
    });
  });
  let at = 0;
  return body.cols.map((n) => lines.slice(at, (at += n)));
}
