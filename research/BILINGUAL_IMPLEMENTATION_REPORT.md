# Bilingual (English–Bangla) Implementation Report — The Next News

## Summary
The site is one Next.js 16 codebase where English and Bangla share all components, page templates, article IDs and images. A single toggle in the header (`বাংলা` in English mode, `English` in Bangla mode) switches the whole site while keeping the current page, article, category and search query.

## Architecture
| Area | Implementation |
| --- | --- |
| Routing | One route tree under `src/app/[locale]/` statically generated for `en` and `bn` (387 pages). English keeps the existing unprefixed URLs (internally rewritten to `/en/...`); Bangla lives under `/bn/...`. |
| Proxy | `src/proxy.ts` (Next.js 16 `proxy` convention, replaces the deprecated `middleware.ts`). Rewrites English, redirects explicit `/en/...` to the unprefixed URL, and restores a remembered Bangla preference on fresh entries (typed URL, bookmark, new visit). |
| Persistence | `tnn_locale` cookie (1 year, `SameSite=Lax`) set by the toggle and by top-level `/bn` page loads. Prefetch/RSC requests never change it. New visitors always get English. |
| Toggle | `src/components/i18n/LanguageSwitch.tsx` — preserves path, query and hash; has `lang`/`hrefLang` and an accessible title. Shown on desktop, tablet and mobile header bars. |
| Dictionaries | `messages/en.json`, `messages/bn.json` via `t()` in `src/i18n/messages.ts`. |
| Content | `src/i18n/articleBn.ts` (95/95 headlines + summaries), `src/i18n/content/*` (article bodies, categories/subcategories, regions, authors, photo alt text/captions, galleries, static pages). Localized articles/galleries carry `locale`, which drives dates and author names in shared cards. |
| Links | `LocaleLink` prefixes every internal link with `/bn` on Bangla pages. |
| Dates | `src/lib/edition.ts` formats in `Asia/Dhaka` with Bangla month/day names, Bengali digits, Bangla relative labels (`৭ ঘণ্টা আগে`) and day periods (`দুপুর ১২:০০`). |
| Typography | Noto Serif Bengali (headlines, body) and Noto Sans Bengali (navigation, metadata) via `next/font`, loaded only on Bangla pages. `html[lang='bn']` rules raise line heights for conjuncts/vowel signs and remove Latin tracking; English typography is unchanged. |
| SEO | `<html lang>`, canonical per locale, `alternates.languages` (`en`/`bn` hreflang), OpenGraph `en_US`/`bn_BD`, localized article JSON-LD URL. |

## Coverage
Header, navigation, dropdown/mobile menus, masthead date, all 14 homepage sections, carousel and tab controls, Editor's Pick/Slow Reads, News From Your Area (Bangla division/district names), category/subcategory pages, article pages (headline, summary, body, byline, dates, breadcrumbs, share/back), multimedia player, photo galleries, search page and results count, author pages, footer, static pages, 404 page, empty states, ARIA labels, ad alt text and educational disclaimers.

Crawling all 189 Bangla routes found no visible or ARIA English text other than brand names (The Next News, TNN, Next Multimedia, the "Beyond the headlines" tagline in the wordmark) and social network names.

## Verification
| Check | Result |
| --- | --- |
| ESLint | Pass, 0 warnings |
| TypeScript (`tsc --noEmit`) | Pass |
| Production build | Pass, 387 static pages |
| Playwright | 75 passed, 1 skipped (61 existing tests still pass; 14 new bilingual tests in `tests/i18n.spec.ts`, desktop + mobile) |
| Bilingual tests | Default English, full switch and back, persistence across navigation/refresh/new visits, article/category/search-query preservation, back/forward, Bangla regional search and dates, hreflang + Bengali font |
| Route crawl | 189 Bangla + 189 English routes: 0 broken links, 0 cross-locale links, 0 console errors, correct `lang` on every page |
| Responsive | 28 routes × 8 widths (360–1920): 0px horizontal overflow |
| Fonts | Computed headline font `Noto Serif Bengali`; `document.fonts.check` true |

Overflow fix: category pages had a pre-existing mobile overflow (290px subcategory thumbnails at 360–430px) in both languages. Thumbnails now shrink only when the column is narrower than the thumbnail; desktop layouts are unchanged.

Screenshots (Bangla home/article/category at 360–1920px, English category at 360/1440px) were captured during QA and kept out of the repository.

## Known limitations
- Advertisement creatives are SVG images with English artwork; their alt text and labels are translated.
- Brand name, wordmark tagline and social network names stay in English by design.
- Translations are static and hand-written; new articles need entries in `src/i18n/articleBn.ts` (or a CMS field) to appear in Bangla, otherwise they fall back to English.
