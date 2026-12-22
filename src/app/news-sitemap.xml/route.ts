import { brand } from '@/config/brand';
import { articleHref } from '@/lib/articles';
import { getContent } from '@/lib/content';

/** Google News sitemap: stories published in the last 48 hours. Refreshed on every publish; scheduled go-lives expire it on time. */
export const revalidate = 600;

const escape = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

export async function GET() {
  const since = Date.now() - 48 * 3600 * 1000;
  const [en, bn] = await Promise.all([getContent('en'), getContent('bn')]);
  const items = [
    ...en.articles.map((a) => ({ a, lang: 'en', prefix: '' })),
    ...bn.articles.map((a) => ({ a, lang: 'bn', prefix: '/bn' })),
  ]
    .filter(({ a }) => {
      const t = Date.parse(a.publishedAt);
      return t >= since && t <= Date.now();
    })
    .slice(0, 1000);
  const body = items
    .map(({ a, lang, prefix }) =>
      `<url><loc>${escape(`${brand.siteUrl}${prefix}${articleHref(a)}`)}</loc><news:news><news:publication><news:name>${escape(brand.name)}</news:name><news:language>${lang}</news:language></news:publication><news:publication_date>${new Date(a.publishedAt).toISOString()}</news:publication_date><news:title>${escape(a.headline)}</news:title></news:news></url>`,
    )
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${body}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
