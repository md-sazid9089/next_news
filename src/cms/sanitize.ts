/**
 * Allow-list sanitiser for article body HTML, used by the server on every save and read (and by the editor before
 * saving). The output is rebuilt from scratch: only known tags are re-emitted with a fixed set of checked attributes,
 * and all other markup is dropped with its text escaped. Pure string code, so it runs on the server and in the browser.
 *
 * Beyond basic formatting it allows:
 *  - body images from the Media Library: `<img>` whose src is `/img/<id>/w<width>` or `/media/<file>`, with alt text;
 *  - figures and captions; simple tables (no attributes);
 *  - approved embeds, stored as `<figure data-embed="youtube" data-id="…">` or
 *    `<figure data-embed="facebook" data-url="https://www.facebook.com/…">`. The public page turns these into
 *    privacy-friendly iframes (src/lib/bodyHtml.ts); raw iframes and scripts are never kept.
 */
const ALLOWED = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 'h2', 'h3', 'blockquote', 'ul', 'ol', 'li', 'a',
  'figure', 'figcaption', 'img', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
]);
const VOID = new Set(['br', 'img']);
const SAFE_HREF = /^(https?:\/\/|\/(?![/\\])|mailto:)/i;
export const BODY_IMAGE_SRC = /^\/(?:img\/[A-Za-z0-9_-]{1,64}\/w\d{3,4}|media\/[A-Za-z0-9._-]{1,120})$/;
export const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
export const FACEBOOK_URL = /^https:\/\/(?:www\.|m\.)?facebook\.com\/[A-Za-z0-9._\-/?=&%]{1,300}$/;

const escapeText = (text: string) =>
  text.replace(/&(?!(?:[a-z][a-z0-9]*|#\d+|#x[a-f0-9]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Reads one attribute value from a raw tag's attribute text (entities decoded for &amp; and &quot; only). */
function attr(rest: string, name: string): string {
  const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(rest);
  return (found?.[1] ?? found?.[2] ?? found?.[3] ?? '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
}

function openTag(name: string, rest: string): string | null {
  switch (name) {
    case 'a': {
      const href = attr(rest, 'href');
      return SAFE_HREF.test(href) ? `<a href="${escapeText(href)}" rel="noopener noreferrer">` : '<a>';
    }
    case 'img': {
      const src = attr(rest, 'src');
      if (!BODY_IMAGE_SRC.test(src)) return null;
      return `<img src="${src}" alt="${escapeText(attr(rest, 'alt').slice(0, 300))}">`;
    }
    case 'figure': {
      const kind = attr(rest, 'data-embed');
      const id = attr(rest, 'data-id');
      const url = attr(rest, 'data-url');
      if (kind === 'youtube' && YOUTUBE_ID.test(id)) return `<figure data-embed="youtube" data-id="${id}">`;
      if (kind === 'facebook' && FACEBOOK_URL.test(url)) return `<figure data-embed="facebook" data-url="${escapeText(url)}">`;
      return '<figure>';
    }
    default:
      return `<${name}>`;
  }
}

export function sanitizeHtml(html: string): string {
  const cleaned = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|iframe|template|noscript|object)\b[\s\S]*?<\/\1\s*>/gi, '');
  const parts = cleaned.split(/(<\/?[a-zA-Z](?:[^<>"']|"[^"]*"|'[^']*')*>)/);
  const open: string[] = [];
  let out = '';
  parts.forEach((part, index) => {
    if (index % 2 === 0) {
      out += escapeText(part);
      return;
    }
    const match = /^<(\/?)([a-zA-Z0-9]+)([\s\S]*)>$/.exec(part);
    if (!match) return;
    const closing = match[1] === '/';
    const raw = match[2]!.toLowerCase();
    // contentEditable produces <div> for new lines.
    const name = raw === 'div' ? 'p' : raw;
    if (!ALLOWED.has(name)) return;
    if (VOID.has(name)) {
      if (closing) return;
      if (name === 'br') out += '<br>';
      else out += openTag(name, match[3]!) ?? '';
      return;
    }
    if (closing) {
      const at = open.lastIndexOf(name);
      if (at === -1) return;
      while (open.length > at) out += `</${open.pop()}>`;
      return;
    }
    const tag = openTag(name, match[3]!);
    if (!tag) return;
    open.push(name);
    out += tag;
  });
  while (open.length) out += `</${open.pop()}>`;
  return out;
}
