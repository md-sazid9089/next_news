import { FACEBOOK_URL, YOUTUBE_ID } from '@/cms/sanitize';

/**
 * Turns sanitised body HTML into what readers get. Runs after `sanitizeHtml`, so every embed id/url and image src
 * here has already been checked against the allow-list.
 *  - Approved embeds become lazy iframes: YouTube through youtube-nocookie.com, Facebook through its plugin page.
 *  - Media Library images get a responsive srcset of the signed variants, lazy loading and async decoding.
 */
const WIDTHS = [480, 768, 1200];

export function readerBodyHtml(html: string): string {
  return html
    .replace(/<figure data-embed="youtube" data-id="([^"]+)">[\s\S]*?<\/figure>/g, (all, id: string) =>
      YOUTUBE_ID.test(id)
        ? `<figure class="tnn-embed"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube video" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></figure>`
        : all,
    )
    .replace(/<figure data-embed="facebook" data-url="([^"]+)">[\s\S]*?<\/figure>/g, (all, url: string) => {
      const plain = url.replace(/&amp;/g, '&');
      if (!FACEBOOK_URL.test(plain)) return all;
      const kind = /\/videos?\/|\/watch|\/reel\//.test(plain) ? 'video' : 'post';
      return `<figure class="tnn-embed tnn-embed-fb"><iframe src="https://www.facebook.com/plugins/${kind}.php?href=${encodeURIComponent(plain)}&amp;show_text=true&amp;width=500" title="Facebook ${kind}" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></figure>`;
    })
    .replace(/<img src="(\/img\/[A-Za-z0-9_-]+)\/w\d+" alt="([^"]*)">/g, (_all, base: string, alt: string) => {
      const srcset = WIDTHS.map((w) => `${base}/w${w} ${w}w`).join(', ');
      return `<img src="${base}/w1200" srcset="${srcset}" sizes="(max-width: 768px) 100vw, 720px" alt="${alt}" loading="lazy" decoding="async">`;
    });
}
