/**
 * Server-side allow-list sanitiser for editor HTML. The output is rebuilt from
 * scratch: only known tags are re-emitted (links keep a safe href), and all other
 * markup is dropped with its text escaped.
 */
const ALLOWED = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'h2', 'h3', 'blockquote', 'ul', 'ol', 'li', 'a']);
const SAFE_HREF = /^(https?:\/\/|\/(?![/\\])|mailto:)/i;

const escapeText = (text: string) =>
  text.replace(/&(?!(?:[a-z][a-z0-9]*|#\d+|#x[a-f0-9]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function sanitizeHtml(html: string): string {
  const cleaned = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|iframe|template)\b[\s\S]*?<\/\1\s*>/gi, '');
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
    if (name === 'br') {
      if (!closing) out += '<br>';
      return;
    }
    if (closing) {
      const at = open.lastIndexOf(name);
      if (at === -1) return;
      while (open.length > at) out += `</${open.pop()}>`;
      return;
    }
    open.push(name);
    if (name !== 'a') {
      out += `<${name}>`;
      return;
    }
    const found = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(match[3]!);
    const href = (found?.[1] ?? found?.[2] ?? '').trim();
    out += SAFE_HREF.test(href) ? `<a href="${escapeText(href)}" rel="noopener noreferrer">` : '<a>';
  });
  while (open.length) out += `</${open.pop()}>`;
  return out;
}
