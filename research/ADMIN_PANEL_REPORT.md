# The Next News — Super Admin Panel (frontend)

Frontend-only newsroom console for a single role, **Super Admin (full system access)**. It is a separate
app shell under its own layout; the public site, its components and `src/data/*` are untouched.
All content operations go through a typed, replaceable mock service that runs in browser memory.

## Private entry and authentication

| Item | Behaviour |
| --- | --- |
| Entry path | Server-only `TNN_ADMIN_PATH` (e.g. `/desk-7f3k2`). Rejected if it contains `admin` or collides with public/conventional paths (`/dashboard`, `/cms`, `/console`, `/panel`, `/api`, `/bn`, `/en`, `/search`, …). Dev fallback: `/newsroom-desk-dev`. Production with no valid path: console does not exist (404). |
| Internal segment | `src/app/tnn-console-internal/` is only reachable through the proxy rewrite; direct requests return 404. |
| Step 1 | Admin Access Key → `POST <path>/api/auth/access-key`, verified on the server; issues a 5-minute signed step cookie. |
| Step 2 | Super Admin Key → `POST <path>/api/auth/super-key`; rejected unless step 1 succeeded. Issues an 8-hour signed session cookie. |
| Key storage | Server env only: `TNN_ADMIN_ACCESS_KEY_SHA256`, `TNN_SUPER_ADMIN_KEY_SHA256`, `TNN_ADMIN_SESSION_SECRET` (≥32 chars). SHA-256 + timing-safe compare. Nothing in `NEXT_PUBLIC_*`, localStorage or sessionStorage. |
| Cookies | `tnn_admin_session`, `tnn_admin_step`: HMAC-SHA256 signed, HttpOnly, SameSite=Strict, Secure in production, path-scoped to the admin path. |
| Hardening | Same-origin check on auth POSTs, 5 failures / 15 min lockout per IP, delayed rejections, `noindex` + `no-store` + `X-Frame-Options: DENY` + `Referrer-Policy: no-referrer` on every console response, no links from the public site/sitemap/robots. |
| Dev mock | Only when `NODE_ENV !== 'production'` **and** `TNN_ADMIN_DEV_MOCK_AUTH=true`, with keys from `TNN_ADMIN_DEV_ACCESS_KEY` / `TNN_ADMIN_DEV_SUPER_KEY`. Production fails closed. |
| Session expiry | Countdown in the top bar; expired sessions show a re-sign-in dialog; server pages re-check the session. |

## Routes (relative to the configured admin path)

| Route | Module |
| --- | --- |
| `/` | Two-step sign-in |
| `/dashboard` | Welcome, totals (all/published/drafts/scheduled/attention), publishing stats, recent activity, quick actions |
| `/articles` | List with search, category/language/status filters, pagination, preview/edit/delete |
| `/articles/new`, `/articles/[id]` | Article Editor (EN/BN versions, rich text, featured image, caption/credit/alt, category/subcategory, tags, author, SEO/social, draft/ready/publish/schedule per language) |
| `/articles/[id]/preview` | Full preview, EN/BN, desktop/mobile |
| `/queue` | Publishing Queue: drafts, ready, scheduled, published, attention lanes |
| `/languages` (`?article=id`) | Language Manager: EN/BN lists, linked translations, missing/outdated status, side-by-side editor, independent publication |
| `/homepage` | Homepage Manager: per-edition (EN/BN) sections, enable/disable, reorder, desktop/mobile order, lead/secondary placements, story picker, layout preview, draft/publish |
| `/media` | Media Library: upload (button/drag-drop), images/videos/galleries, search/filter, preview, alt/caption/credit, file + usage info, in-use delete protection |
| `/taxonomy` | Categories (with subcategories, nav toggle) and tags: CRUD, search |
| `/advertisements` | Campaigns (schedule, active/scheduled/paused/expired, sponsored flag, creative preview, CTR) and placements |
| `/analytics` | 7/30/90-day page views, visitors, engaged time, bounce, daily chart, popular articles, sections, language/device/referrer mix |
| `/settings` | General, per-language site SEO, canonical URL, social metadata, article SEO issues |
| `/security` | Account, key configuration + rotation helper (hash generator), session details, login activity, failed attempts, content and publishing history |
| `/api/auth/{session,access-key,super-key,logout}` | Server auth endpoints |

Every module has loading skeletons, empty and error states (`?simulate=empty|error|slow`), validation,
disabled/busy buttons, confirmation dialogs, toasts, unsaved-change warnings and responsive layouts
(sidebar drawer < 1024px, tables become cards < 760px).

## Files

- Modified: `src/proxy.ts` (admin rewrite + internal 404), `eslint.config.mjs` (allow `<img>` in admin previews of arbitrary/blob uploads).
- Added: `src/admin/**` (paths, server auth/session/config/security log, types, utils, seed + service, hooks, UI primitives, shell, editor components, 13 screens, CSS), `src/app/tnn-console-internal/**` (layouts, 15 pages, auth route), `tests/admin/admin.spec.ts`, `tests/admin/shot.mjs`, this report.

## Test results

| Check | Result |
| --- | --- |
| ESLint | pass, 0 warnings |
| TypeScript (`tsc --noEmit`) | pass |
| Production build | pass; all console routes are request-time (ƒ) |
| Playwright (all, desktop + mobile), dev server with mock auth | **99 passed, 1 skipped** (75 public + 24 admin) |
| Playwright (all), production server with real SHA-256 key hashes and `TNN_ADMIN_PATH` | **99 passed, 1 skipped** |
| Production fail-closed | no `TNN_ADMIN_PATH`: dev path, internal segment, `/admin` and internal API all 404; path set but no hashes (even with dev mock flags): sign-in returns `503 not-configured`, console pages redirect to sign-in |
| Admin route sweep (dev), 15 routes × 1440/1024/768/390/360 | 0px horizontal overflow, 0 console errors |

Admin tests need dev mock auth on the server and `ADMIN_ACCESS_KEY` / `ADMIN_SUPER_KEY` in the test env; they skip otherwise.

## Incomplete / mock-only

- All data is an in-memory mock seeded from the public demo content; changes reset on full page reload and never reach the public site.
- Media upload keeps a `blob:` URL only; no storage, transcoding or galleries persistence.
- Analytics numbers are generated.
- Key rotation only generates SHA-256 hashes; secrets must be updated in the hosting provider and redeployed.
- Homepage preview is schematic; the public homepage still reads `src/data/homepage.ts`.
- Rich text uses `contentEditable` + `execCommand` with client-side allow-list sanitising.

## Backend/API requirements

1. Article API: CRUD, per-language versions/status, scheduling worker, version history, slug uniqueness, server-side HTML sanitising.
2. Homepage config API consumed by the public homepage (per edition, desktop/mobile order).
3. Media storage (object storage + CDN), image derivatives, video transcoding, usage index.
4. Taxonomy, ads/campaign serving + impression/click tracking, settings store.
5. Analytics ingestion/aggregation.
6. Persistent audit log and shared rate-limit store (e.g. Postgres/Redis).
7. Implement `AdminContentService` (`src/admin/data/service.ts`) against these APIs; screens need no changes.

## Known security limitations

- Rate limiting and auth/audit logs are per-process memory: reset on restart, not shared across serverless instances.
- Two static shared keys, no per-person identity, MFA/WebAuthn, or server-side session revocation list (logout clears cookies; a stolen cookie stays valid until expiry).
- No CSRF token beyond SameSite=Strict + Origin check (adequate for these JSON endpoints, but add tokens when mutating APIs exist).
- The secret path is obscurity, not access control; the keys are the control.
- Client-side sanitising is not a security boundary.

## Recommended next steps

1. Set `TNN_ADMIN_PATH`, the two key hashes and `TNN_ADMIN_SESSION_SECRET` in Vercel (production + preview) before any deploy.
2. Build the backend above and swap the mock service.
3. Replace the static keys with per-user accounts + MFA, server-side sessions and a persistent audit log.
4. Move the editor to a schema-based editor (e.g. ProseMirror/Tiptap).
5. Add roles (Reporter/Editor/Translator) once identity exists; `AdminRole` is already a union.
