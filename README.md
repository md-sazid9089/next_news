# The Next News

**The Next News** is an unofficial, educational demonstration of a modern newspaper frontend: editorial layout,
typography scale, spacing, responsive behaviour and interactions (originally modelled on thedailystar.net). It exists
to teach editorial layout and digital publishing patterns. It is **not affiliated with or endorsed by The Daily
Star**.

All articles, people, advertisements and the wordmark are original demonstration content. Photographs are
AI-generated and stored locally; nothing is hotlinked, so the app works offline.

## Stack
Next.js 16 (App Router) · React 19 · TypeScript (strict) · CSS Modules + CSS custom properties · CSS Grid/Flexbox ·
`next/image` · `next/font` · lucide-react · Playwright · ESLint. No backend, database, auth or CMS.

## Commands
| Command | Purpose |
|---|---|
| `pnpm dev` | Dev server (in Figma Make the preview server is managed for you) |
| `pnpm build` / `pnpm start` | Production build / serve (set `NODE_ENV=production` if your shell exports another value) |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Playwright functional tests (needs a running server; `BASE_URL` overrides `http://localhost:3000`) |
| `node tests/visual/capture.mjs before` / `node tests/visual/capture.mjs after` | Screenshots at all 8 viewports → `references/screenshots/{before,after}/` |
| `node tests/visual/geometry.mjs 1440` | Original-vs-clone landmark geometry → `research/measurements/` |

## Structure
`src/app` routes · `src/components/{layout,news,homepage,common,pages}` · `src/data` (swap for an API/CMS adapter
returning the same types) · `src/styles/tokens.css` (measured design tokens) · `src/config/brand.ts` (brand and
site URL configuration) · `src/lib` · `research/` documentation · `tests/` Playwright specs and visual scripts.

## Routes
`/` · `/tnn-plus` · `/next-multimedia` · `/{category}` · `/{category}/{sub}` · `/{category}[/{sub}]/news/{slug}` ·
`/todays-news` · `/top-news-center` · `/search` (keyword and division/district) · `/author/{slug}` · `/photo` ·
`/photo/{slug}` · static pages such as `/about-us`. Legacy `/ds-plus` and `/ds-multimedia` paths redirect to the
renamed sections. E-paper, Bangla edition, account, apps, archive and conference hall are labelled placeholders.

## Documentation
See `research/` — WEBSITE_AUDIT, DESIGN_SYSTEM, COMPONENT_INVENTORY, RESPONSIVE_ANALYSIS, VISUAL_QA_REPORT,
IMPLEMENTATION_STATUS and REBRANDING_REPORT.

## Notes
- The three PDFs listed in the brief (`references/*.pdf`) were **not present** in the repository, so the live site was
  the only reference. See `research/VISUAL_QA_REPORT.md`.
- Original-site screenshots in `references/screenshots/original/` are third-party captures kept locally and git-ignored.
