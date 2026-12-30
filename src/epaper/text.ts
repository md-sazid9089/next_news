/** Plain paragraphs of a story body, for the printed page. Pictures, embeds and tables are left to the website. */

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…' };

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? all;
    const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
}

/** Control and invisible formatting characters go, except the joiners Bangla spelling needs. */
export const cleanText = (text: string) => text.normalize('NFC').replace(/[\u0000-\u001f\u007f\u00ad\u200b\u200e\u200f\u2028\u2029\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();

export function paragraphsOf(html: string): string[] {
  return html
    .replace(/<(figure|table|iframe|script|style)\b[\s\S]*?<\/\1>/gi, '\n')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?(p|h[1-6]|li|ul|ol|blockquote|div|section|hr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .split('\n')
    .map((t) => cleanText(decode(t)))
    .filter(Boolean);
}
