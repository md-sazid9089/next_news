# The Next News

**The Next News** is an unofficial, educational demo of a bilingual (English / Bangla) newspaper website, with a
private newsroom admin panel. It was originally modelled on the layout of thedailystar.net. It is **not affiliated
with or endorsed by The Daily Star**. All articles, people, ads and photos are fictional demo content; the photos are
AI-generated and stored locally.

> **Status (11 December 2026):** the frontend is live on Vercel. A database backend has been built and works
> locally, but it is **not committed or deployed yet**. See [Current status](#current-status).

---

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js 16.5 (App Router, Turbopack), React 19, TypeScript (strict) |
| Styling | CSS Modules and CSS custom properties (no Tailwind) |
| CMS / data layer | Payload CMS 3.95, used only as a server-side library (its admin UI and HTTP API are disabled) |
| Database | PostgreSQL 17 (`@payloadcms/db-postgres`) |
| Images | `next/image` and `sharp` |
| Tests | Playwright (desktop and mobile projects), ESLint, `tsc` |
| Runtime | Node 26.13.1, pnpm 10.34.3, `"type": "module"` |
| Local development | Docker Compose: `app` (Next dev server) and `db` (Postgres 17) |
| Hosting | Vercel project `zippy-carbon-v09j4mq`, custom domain `www.nextnews.online` |

---

## What the app does

### Public site
- **Homepage** with editorial sections: Top News, Lead story and carousel, Supporting stories, Spotlight, category
  columns, Feature, News From Your Area, Editor's Pick / Slow Reads, Next Multimedia, In Case You Missed It and
  In Pictures.
- **Pages:**
  - category and subcategory pages
  - article pages at `/{category}[/{sub}]/news/{slug}`
  - author pages
  - search, by keyword or by division/district
  - Today's News and Top News Center
  - photo galleries
  - static pages such as About Us
- **Languages:** English URLs have no prefix; Bangla lives under `/bn`. A cookie remembers the reader's language.
- The site is set to `noindex`, because it is a demo.

### Admin panel ("Newsroom Console")
- **Private entry:**
  - The admin lives at a secret path set by `TNN_ADMIN_PATH`. In development the fallback is `/newsroom-desk-dev`.
  - The internal route `/tnn-console-internal` is never reachable directly; the proxy rewrites the secret path to it.
- **Two-step sign-in:**
  - The reader enters an Access Key, then a Super Admin Key.
  - The keys are checked against SHA-256 hashes stored in server environment variables.
  - Success sets an HMAC-signed, HttpOnly session cookie that lasts 8 hours.
  - After 5 failed attempts in 15 minutes, that IP is locked out.
- **Modules:**
  - Dashboard
  - Articles list
  - Article Editor (EN/BN versions, rich text, image, SEO, draft / ready / scheduled / published per language)
  - Publishing Queue
  - Language Manager
  - Homepage Manager (choose the story in each slot, enable/disable and reorder sections, save a draft or publish)
  - Media Library (uploads)
  - Categories & Tags
  - Advertisements
  - Analytics (sample numbers only)
  - SEO & Settings
  - Security & Audit (sign-in log)

---

## Architecture

```
Browser (admin screens)
   │  adminService  (src/admin/data/service.ts)
   │  a small HTTP client: every call becomes POST {adminPath}/api/content {method, args}
   ▼
Route handler  src/app/tnn-console-internal/api/content/route.ts
   • checks same-origin and a valid session cookie
   • src/cms/newsroom.ts: loads the database snapshot, runs the business rules, saves changed records
   • src/admin/data/logic.ts: the business rules (validation, status changes, activity log)
   • server-side HTML sanitising (src/cms/sanitize.ts)
   • after a write: revalidatePath('/[locale]', 'layout') so the public pages refresh
   ▼
Payload Local API  (src/payload.config.ts, src/cms/*)
   ▼
PostgreSQL
   ▲
Public pages  src/app/[locale]/**
   • src/lib/content.ts: getContent(locale) returns published articles and the *published* homepage layout
   • falls back to the bundled demo data in src/data/* when no database is configured
   • ISR: revalidate = 60 seconds, plus on-demand revalidation after admin edits
```

### Data model
To match the existing admin TypeScript types exactly, the database uses two generic Payload collections
([src/cms/collections.ts](src/cms/collections.ts)):

- **`records`** has the columns `key` (unique), `kind`, `position` and `data` (JSON).
  - The `kind` column holds one of: `article`, `media`, `category`, `tag`, `campaign`, `activity`, `doc`,
    `auth-event` or `auth-failure`.
  - The `doc` rows include `doc:homepage` (the draft layout), `doc:homepage-live` (the published layout the public
    site reads) and `doc:settings`.
- **`media-files`** stores uploaded file bytes as base64, plus the MIME type. They are served from
  `/media/{id}.{ext}` with an immutable cache header.

Every collection denies access through Payload's own access control. The only way in is the session-checked API
route.

The `data` JSON follows the types in [src/admin/types.ts](src/admin/types.ts). The main ones are:
- `AdminArticle`, which holds a `versions.en` and `versions.bn` entry, each with its own status
- `HomepageConfig`
- `MediaAsset`
- `Campaign`
- `SiteSettings`

### Key files
| Path | Purpose |
|---|---|
| `src/proxy.ts` | Language routing and the admin path rewrite |
| `src/admin/server/*` | Authentication (key hashes, signed cookies), login rate limiting and audit log |
| `src/admin/data/contract.ts` | The `AdminContentService` interface and the `AdminServiceError` class |
| `src/admin/data/logic.ts` | Server-side newsroom rules |
| `src/admin/data/service.ts` | Browser HTTP client for the admin |
| `src/admin/data/seed.ts` | Builds the initial newsroom data from the bundled demo content |
| `src/cms/store.ts` | Load, diff and persist records; seeding; applying scheduled publishes |
| `src/cms/newsroom.ts` | Dispatches API methods and validates uploads |
| `src/lib/content.ts` | Public content loader |
| `src/migrations/` | Payload/Drizzle SQL migrations |
| `scripts/seed.ts` | Imports the demo content into an empty database; does nothing if the database already has content |
| `scripts/vercel-build.mjs` | Vercel build: runs `db:setup` when a database is configured, then `next build` |

---

## Running locally

```bash
docker compose up -d --build          # app on http://localhost:3000, Postgres inside the Compose network
docker compose exec app pnpm db:setup # run migrations and seed the demo content (safe to rerun)
docker compose exec app pnpm lint
docker compose exec app pnpm typecheck
docker compose exec app pnpm build
pnpm test                             # Playwright against a running server (BASE_URL overrides localhost:3000)
```

`compose.yaml` sets the local-only values `DATABASE_URL` and `PAYLOAD_SECRET`. To use the admin in development, set
`TNN_ADMIN_DEV_MOCK_AUTH=true`, `TNN_ADMIN_DEV_ACCESS_KEY` and `TNN_ADMIN_DEV_SUPER_KEY`, then open
`/newsroom-desk-dev`.

### Environment variables
| Variable | Purpose |
|---|---|
| `DATABASE_URL` (or `POSTGRES_URL`) | Postgres connection. If it is missing, the site runs on the bundled demo data. |
| `PAYLOAD_SECRET` | Secret of 32 or more characters, required together with the database URL |
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL |
| `TNN_ADMIN_PATH` | Secret admin entry path. If it is missing in production, the admin returns 404. |
| `TNN_ADMIN_ACCESS_KEY_SHA256`, `TNN_SUPER_ADMIN_KEY_SHA256` | Hex SHA-256 hashes of the two admin keys |
| `TNN_ADMIN_SESSION_SECRET` | HMAC secret for session cookies, 32 or more characters |

---

## Current status

### Done and verified locally
- Payload and Postgres are connected. The first migration ran, and the demo content was seeded: 102 articles,
  38 media items, 10 categories, 15 tags, 7 campaigns, plus the homepage layout and settings.
- The admin panel saves to the database instead of browser memory, so changes survive a reload.
- The public pages read from the database. New articles are rendered on demand, so they no longer need a rebuild.
- Media uploads are stored in Postgres. Each file must be under 4 MB, because of Vercel's 4.5 MB request body limit.
  The file type is checked from its first bytes.
- Security fixes:
  - Article HTML is sanitised on the server.
  - The JSON-LD on article pages escapes `<`.
  - Login rate limiting and the audit log are stored in the database, so they work across serverless instances.
- `pnpm typecheck` passes. `pnpm lint` has 0 errors.

### Not done yet
1. **The production build is unconfirmed.** The last run was interrupted while generating static pages (147 of 197).
2. **Playwright tests have not been rerun.** Some admin tests assumed in-memory data and may need updating.
3. **Nothing is committed.** The work is on the branch `feature/backend-integration`.
4. **Nothing is deployed:**
   - No Postgres database exists for Vercel yet (Neon via the Vercel Marketplace is the likely option).
   - The production environment variables above still need setting.
   - The branch then needs merging to `main`, which deploys to production automatically.
5. The `main` branch does not have the admin panel yet; it is only on the feature branches.

### Known limitations and open questions
- The Analytics screen shows generated sample numbers.
- The Bangla article bodies in the demo content are templated, not translated story by story.
- Admin sign-in uses two shared keys, with no individual user accounts, MFA or server-side session revocation.
- Storing media in Postgres is fine for a demo. Object storage such as Vercel Blob or S3 would be better at scale.
- The generic `records` JSON table was chosen to match the existing admin types quickly. Normalised Payload
  collections would allow proper querying and indexing later.
- Each admin write loads the full record set, which works at about 100 articles but won't scale far.
- Running the CLI needs `"type": "module"` in `package.json`; the Payload CLI failed on Node 26 without it.
- `research/` holds the earlier audits and reports, and `docs/BACKEND_PROGRESS.md` is the backend work log.
