# The Next News — Frontend Production Readiness

Date: 2026-12-05  
Scope: existing Next.js frontend only; no redesign, backend, CMS, framework or content-model changes.

## Executive result

The frontend is production-ready as a static educational news UI. The largest payload problem — the 8.11 MB header GIF being fetched on every page — is fixed: modern browsers now load optimized MP4/WebM banner media plus a small WebP poster, while the GIF remains only as a no-video fallback and reduced-motion users get a static poster.

Public production URL remains `https://zippy-carbon-v09j4mq-md-sazid9089s-projects.vercel.app/`. The stale `https://zippy-carbon-v09j4mq.tmp.now` alias is still a Vercel domain/alias issue and was not changed.

## Header animation optimization

Source GIF: `public/branding/header-banner.gif` — 2500×250, 206 frames, 6.18s, GIF87a with an unused alpha channel, 8,108,036 bytes.

Generated local assets:

| Asset | Bytes | vs GIF | Notes |
|---|---:|---:|---|
| `header-banner.gif` | 8,108,036 | baseline | Retained as fallback only. |
| `header-banner.mp4` | 311,313 | -96.2% | H.264, `yuv420p`, faststart, same 2500×250 / 6.18s. |
| `header-banner.webm` | 421,225 | -94.8% | VP9, `yuv420p`, same 2500×250 / 6.18s. |
| `header-banner-poster.webp` | 37,852 | -99.5% | Static WebP poster for reduced motion / video poster. |

Implementation: `src/components/homepage/TopAdvertisement.tsx` is now a small client component that SSRs the video path, then chooses `video`, `gif` or `poster` after hydration. Chromium no longer fetches the GIF; the GIF is fetched only when video playback is unsupported or the video errors. `prefers-reduced-motion` renders the static WebP poster and updates if the preference changes. Layout is unchanged: full-width 10:1 banner with intrinsic 2500×250 dimensions.

Local resource-timing after optimization still recorded both `<source>` candidates (`mp4` + `webm`) plus poster in Chromium: about 770 KB banner media versus about 8.83 MB when the GIF fallback was inside `<video>`.

## Performance measurements

Lighthouse 12, simulated throttling, local production build:

| Run | Perf score | FCP | LCP | TBT | CLS | SI | TTI |
|---|---:|---:|---:|---:|---:|---:|---:|
| Desktop before | 0.66 | 2.0s | 4.7s | 110ms | 0 | 2.0s | 5.5s |
| Desktop after | 0.67 | 2.0s | 4.3s | 100ms | 0 | 2.0s | 5.3s |
| Mobile before | 0.84 | 2.0s | 4.2s | 70ms | 0 | 2.0s | 5.4s |
| Mobile after | 0.79 | 2.0s | 5.2s | 50ms | 0 | 2.0s | 5.3s |

Notes: mobile LCP varied between Lighthouse runs under simulated throttling; the GIF-specific opportunities disappeared after the change. Remaining Lighthouse opportunities are render-blocking CSS (~740ms estimated), ~30 KiB unused JS, ~48 KiB responsive-image savings and ~13 KiB legacy-JS savings.

Browser resource measurements, unthrottled local Chromium:

| Viewport | Before total transfer | After total transfer | After banner fetches |
|---|---:|---:|---|
| Desktop 1440×900 | 10,006,363 B | 1,895,307 B | mp4 311,613 B + webm 421,525 B + poster 38,152 B |
| Mobile 390×844 | 9,560,654 B | 1,452,331 B | same banner media, smaller image set |

After-change Web Vitals in the same unthrottled runs were healthy: CLS 0, TBT 0–35ms desktop / 0–79ms mobile across runs, LCP ~123–293ms depending on run/viewport. JS transfer was about 185 KB across ~20 scripts; fonts were about 220 KB across 8 WOFF2 files; DOM size was 529 nodes desktop / 1,527 mobile.

Caching checked locally: HTML `/` returned `Cache-Control: s-maxage=31536000`; hashed `_next/static` CSS returned `Cache-Control: public, max-age=31536000, immutable`; `public/branding` media returned `Cache-Control: public, max-age=0` with ETag/Last-Modified for revalidation.

## Font-loading correction

The Next.js build warning for Libre Caslon Condensed fallback metrics is resolved by setting `adjustFontFallback: false` in `src/app/fonts.ts`. Build now completes with no font fallback warning, and CLS remained 0 in post-change browser runs.

## Dates and timestamps

`src/lib/edition.ts` still pins `EDITION_DATE` to `2026-12-04T12:00:00+06:00` so the static demonstration edition, gallery titles and the 61 Playwright assertions remain deterministic. Formatting was changed from a manual UTC+6 shift to `Intl.DateTimeFormat` with `timeZone: 'Asia/Dhaka'` for `formatDate`, `formatLongDate`, `formatDateTime` and the relative-date fallback path. Masthead dates, article metadata and gallery timestamps therefore render in Asia/Dhaka.

This is intentionally not a live clock: a production newspaper should drive edition dates from CMS publish dates or request-time rendering/ISR.

## Deployment and domain status

- Git is connected to `main`; pushes to `main` trigger Vercel production deployments.
- Stable public production URL: `https://zippy-carbon-v09j4mq-md-sazid9089s-projects.vercel.app/`.
- Deployment-specific and `git-main` `*.vercel.app` URLs were verified serving The Next News after Vercel Authentication was disabled earlier with user approval.
- `https://zippy-carbon-v09j4mq.tmp.now` still serves the old Daily Star build. Evidence points to a Vercel claimed-`tmp.now` alias problem: promote reported success, but the alias still pointed to the old deployment and the alias API returned `domain_not_found`. No repeated redeploys were attempted for this domain-config issue.
- This readiness commit is local; it has not been pushed or deployed in this step.

## Security findings

Current state: Vercel Authentication is disabled for the project, so `*.vercel.app` deployment URLs are public, including preview deployments unless Vercel’s separate Standard Protection behavior applies. This was a user-approved change to make the public production URL reachable.

Available protection options by plan, per Vercel docs:

| Option | Hobby | Pro | Enterprise |
|---|---|---|---|
| Vercel Authentication | Included | Included | Included |
| Standard Protection | Included | Included | Included |
| All Deployments protection | Included | Included | Included |
| Deployment Protection Exceptions | Included | Included | Included |
| Protection Bypass for Automation | Included | Included | Included |
| OPTIONS Allowlist | Included | Included | Included |
| Shareable Links | Included, limited | Included | Included |
| Protected Source Maps | Included | Included | Included |
| Password Protection | Not available | $20/project/month | Included |
| Passport | Not available | Not available | Custom |
| Trusted IPs | Not available | Not available | Included |

Recommendation: if preview deployments should not be public, re-enable Vercel Authentication or use Standard/All Deployments protection; add a custom domain for the stable public production URL. No security-sensitive configuration was changed in this readiness pass.

Public exposure checks against production returned 404 for `/research/REBRANDING_REPORT.md`, `/research/FRONTEND_PRODUCTION_READINESS.md`, `/.env`, `/.env.local`, `/README.md`, `/package.json`, `/src/config/brand.ts`, `/node_modules/next/package.json`, `/server-only` and `/api`. Repo scan found no `.env`, key, certificate or credential files. `research/` is committed documentation but is not served by Next.js.

## Remaining placeholders and backend integration points

Clearly disclosed demonstration/placeholder areas:

- Static editorial content, authors, categories, galleries and advertisements are local fictional/demo data.
- Ads are SVG creatives labelled “Demo advertisement”; gallery captions state photos are AI-generated for the educational demo.
- `About Us`, `Contact Us`, `Comment Policy`, `Advertisement`, `Privacy Policy` include explicit educational/demo disclaimers and non-affiliation with The Daily Star.
- Placeholder pages requiring backend/external services: `/apps`, `/archive`, `/conference-hall`, `/e-paper`, `/bangla`, `/account`.
- Comments are disabled because they require a backend service.
- Video playback is simulated (`Demonstration playback`), not a real player/DRM pipeline.
- Search is local/static over bundled data.

Recommended backend integration points when moving beyond the demo: CMS/API for articles, authors, categories and galleries; authentication/subscription for `/account` and TNN+; comments moderation service; date-based archive queries; e-paper replica generation; Bangla edition content; conference-hall booking; contact/newsletter endpoints; real video hosting/analytics; ad serving; and privacy-compliant analytics if added.

## Regression results

- `corepack pnpm lint`: passed.
- `corepack pnpm typecheck`: passed.
- `corepack pnpm build`: passed; 195 static pages; no Libre Caslon fallback warning.
- `corepack pnpm test`: Playwright **61 passed, 1 skipped** on desktop + mobile projects.
- Internal route/console crawl: **169 routes visited, 0 bad statuses, 0 console errors/page errors**.
- Responsive screenshots: 16 captures (8 before production GIF build, 8 after local optimized build) at 1920/1440/1280/1024/768/430/390/360; horizontal overflow was 0px at every width; banner media was `img`/GIF before and `video`/MP4 after.
- `git diff --check`: passed.

## Known limitations

- `tmp.now` remains stale due to the Vercel alias issue; use the `vercel.app` production URL.
- Public `*.vercel.app` URLs are unauthenticated after the earlier approved protection change.
- Lighthouse mobile LCP remained in the ~4–5s simulated-throttling range; remaining render-blocking CSS and small JS/unused-JS opportunities were not changed to avoid risky redesigns.
- Chromium resource timing recorded both MP4 and WebM banner sources; the combined banner payload is still ~90% smaller than the GIF path.
- Dates are deterministic to the pinned demo edition, not a live news clock.
- All news content is fictional demonstration material.
