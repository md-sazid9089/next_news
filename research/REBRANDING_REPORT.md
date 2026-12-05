# The Next News — Rebranding Report

## Scope
Rebranded the existing educational newspaper frontend from Daily Star / DS+ / Star Multimedia to **The Next News / TNN / TNN+ / Next Multimedia** while preserving the frontend design, content model, routes structure and functionality.

## Brand configuration
- Added centralized config: `src/config/brand.ts`.
- Required values: `name: The Next News`, `shortName: TNN`, `projectName: the-next-news`, `primaryColor: #172F4E`, `secondaryColor: #FFFFFF`, `multimediaName: Next Multimedia`, `premiumSectionName: TNN+`, `tagline: Beyond the Headlines`.
- Extended with `description`, `siteUrl`, logo paths and social URLs.
- `siteUrl` uses `NEXT_PUBLIC_SITE_URL` when set, otherwise the current temporary deployment origin `https://zippy-carbon-v09j4mq.tmp.now`.

## Logo and visual assets
Generated under `public/branding/`:

| File | Purpose |
|---|---|
| `logo-primary.png` | Primary brand icon from `with bg.png`, optimized square derivative. |
| `logo-white.png` | White N mark for dark backgrounds / multimedia use. |
| `logo-dark.svg` | Self-contained SVG N mark: supplied alpha shape filled with brand navy `#172F4E`; used by the compact mobile masthead. |
| `wordmark.svg` | Independent SVG wordmark asset generated from the supplied brand geometry. |
| `favicon.ico` | Browser favicon. |
| `icon-192.png` / `icon-512.png` | PWA/app icons. |
| `apple-touch-icon.png` | Apple touch icon. |
| `og-image.png` | 1200×630 Open Graph image. |

The supplied source images were preserved and processed only into optimized derivatives; no shadows, gradients, borders or extra symbols were added.

## Masthead / wordmark
- Replaced the Daily Star nameplate path with an independent SVG outline of **The Next News** set in UnifrakturMaguntia (SIL OFL 1.1), fitted inside the existing 220×64 nameplate box without non-uniform scaling.
- Desktop masthead and footer use the full blackletter wordmark in brand navy.
- Mobile uses a compact N monogram + `TNN` lockup so the header height and controls stay unchanged.
- Date position, two featured story blocks, navigation positioning and header proportions were preserved.
- Added `--color-brand: #172f4e` to `src/styles/tokens.css`; existing editorial red and neutral colors were retained.

## Metadata and structured data
- Root metadata now uses `brand`: title template, description, application name, canonical base, icons, Open Graph, Twitter/X card, theme color and robots.
- Added `src/app/manifest.ts` for the web app manifest.
- Added `src/lib/seo.ts` `pageMetadata()` for per-page title, description, canonical URL, Open Graph and Twitter metadata.
- Applied page metadata to the catch-all article/category/static routes, search, Today’s News, Top News Center, photo index/gallery and author pages.
- Added Organization + WebSite JSON-LD in the root layout and NewsArticle JSON-LD on article pages.
- No production domain or social accounts were invented; canonical URLs derive from `NEXT_PUBLIC_SITE_URL` or the current deployment origin.

## Routing and links
- Renamed premium section route/content from `ds-plus` / `DS+` to `tnn-plus` / `TNN+`.
- Renamed multimedia route/content from `ds-multimedia` / `Star Multimedia` to `next-multimedia` / `Next Multimedia`.
- Added permanent redirects in `next.config.ts`:
  - `/ds-plus/:path*` → `/tnn-plus/:path*`
  - `/ds-multimedia/:path*` → `/next-multimedia/:path*`
- Updated navigation data, category pages, multimedia section labels, article category references, author desk name, advertisements and internal route expectations.
- Replaced the Star Multimedia promo SVG with `public/advertisements/next-multimedia-1600x272.svg`.

## Reader-facing disclosure
- Footer copyright now reads `© 2026 The Next News | Educational demonstration platform`.
- Footer includes the required educational demonstration disclosure.
- About Us retains factual attribution that the interface study was originally modelled on `thedailystar.net` and is not affiliated with The Daily Star.
- Article demonstration copy now identifies The Next News as an educational news platform.

## Project configuration
- `package.json` name changed to `the-next-news`.
- README title/description/routes/documentation updated for The Next News.
- `.figma/make/site.json` description updated.
- ESLint now ignores `.vercel/**` build output.
- Generated before/after screenshot directories are git-ignored because they are large local QA artifacts.

## Remaining previous-brand references
Repository search found only intentional categories:
- Required attribution/disclaimer: README, package description, About Us static page.
- Backward-compatible redirects/tests: `next.config.ts`, `tests/homepage.spec.ts`.
- Research/visual reference tooling that intentionally probes `thedailystar.net`: `tests/visual/*`, `research/WEBSITE_AUDIT.md`, `research/tools/build-nameplate.mjs`.
No unintended public-facing old branding remains on the checked routes.

## Verification results
- `corepack pnpm lint` — passed.
- `corepack pnpm typecheck` — passed.
- `corepack pnpm build` — passed; 195 static pages generated. Existing warning remains: Next could not find font override values for `Libre Caslon Condensed`.
- `corepack pnpm test` — **61 passed, 1 skipped** on desktop + mobile Playwright projects.
- Internal link crawl from key routes — **186 internal routes checked, all OK**.
- Console/page-error check on key routes — **no console errors**.
- Responsive capture — horizontal overflow was `0px` at 1920, 1440, 1280, 1024, 768, 430, 390 and 360 widths.

### Playwright fixes made during verification
- Carousel test now uses a stable `data-track` hook and measures the actual track step instead of CSS-module class names.
- Search panel test now matches the form’s `search` role; header search inputs use `type="search"` and variant-specific panel IDs fix duplicate `search-panel` IDs.
- Branding tests cover title, masthead label, favicon, OG site name, theme color, footer copyright/disclosure, TNN+ navigation, Next Multimedia branding and absence of unintended old-brand text on public pages.

## Screenshots
Before captures were taken from the previous deployment; after captures were taken from the local production build.

- Before: `references/screenshots/before/home-{width}x{height}.png` and `*-fold.png` for all 8 viewports.
- After: `references/screenshots/after/home-{width}x{height}.png` and `*-fold.png` for all 8 viewports.
- These directories are intentionally git-ignored local QA artifacts (~95 MB total).

Visual inspection confirmed the navy blackletter wordmark is readable on desktop, the compact N + TNN lockup works on mobile, footer branding is legible, and no overlap/clipping/horizontal overflow was observed.

## External deployment note
No secrets, credentials, repository remotes or external infrastructure were changed. The previously created Vercel deployment still serves the pre-rebrand build; redeploy the committed `the-next-news` code to update production. If the Vercel project/domain should also be renamed from `zippy-carbon-v09j4mq` / `next_news`, that is an external service change and was not performed without authorization.
