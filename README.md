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
  - Security & Audit (append-only audit log)
  - Staff, Access Keys and My Account (staff authentication, see below)

---

## Architecture

```
Browser (admin screens)
   │  adminService  (src/admin/data/service.ts)
   │  a small HTTP client: every call becomes POST {adminPath}/api/content {method, args}
   ▼
Route handler  src/app/tnn-console-internal/api/content/route.ts
   • checks same-origin and a valid staff session (src/staff/principal.ts), then the role policy (src/staff/rbac.ts)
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
  `/media/{id}.{ext}` as `private, no-cache` with the upload id as ETag, so a deleted upload is gone on the next
  request. Uploads skip the Next.js image optimiser, whose CDN copies would outlive a deletion.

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
| `src/staff/*` | Staff authentication: gate, passwords, TOTP, sessions, RBAC, recovery, email, audit ([docs/PHASE_1_ARCHITECTURE.md](docs/PHASE_1_ARCHITECTURE.md)) |
| `src/admin/server/*` | Legacy shared-key sign-in (used until `STAFF_AUTH_MODE=staff`) |
| `scripts/staff-admin.ts` | Offline staff administration: `status`, `bootstrap-owner`, `recover-owner`, `create-key`, `seed-e2e` (preview) |
| `src/admin/data/contract.ts` | The `AdminContentService` interface and the `AdminServiceError` class |
| `src/admin/data/logic.ts` | Server-side newsroom rules |
| `src/admin/data/service.ts` | Browser HTTP client for the admin |
| `src/admin/data/seed.ts` | Builds the initial newsroom data from the bundled demo content |
| `src/cms/store.ts` | Load, diff and persist records; seeding; applying scheduled publishes |
| `src/cms/newsroom.ts` | Dispatches API methods and validates uploads |
| `src/lib/content.ts` | Public content loader |
| `src/migrations/` | Payload/Drizzle SQL migrations; `20261212_000000_staff_auth` adds the separate `staff_auth` schema |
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
docker compose exec app pnpm test:unit          # staff-auth unit tests
pnpm test                             # Playwright against a running server (BASE_URL overrides localhost:3000)
```

The staff-auth integration tests (`pnpm test:integration`) need a disposable database whose name contains
`auth_test`, plus `STAFF_AUTH_MODE`, `STAFF_KEY_PEPPER`, `MFA_ENCRYPTION_KEY`, `AUTH_ORIGIN` and `EMAIL_TRANSPORT=test`;
[.github/workflows/ci.yml](.github/workflows/ci.yml) shows the exact setup.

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
| `TNN_ADMIN_SESSION_SECRET` | HMAC secret for legacy session cookies, 32 or more characters |
| `STAFF_AUTH_MODE`, `STAFF_KEY_PEPPER`, `MFA_ENCRYPTION_KEY`, `AUTH_ORIGIN`, email variables | Staff authentication; see [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) |

---

## Current status

See [docs/PRODUCTION_READINESS_REPORT.md](docs/PRODUCTION_READINESS_REPORT.md) for the release verdict and test
results, and [docs/PROJECT_STATUS_REPORT.md](docs/PROJECT_STATUS_REPORT.md) for the component-by-component audit. Operational detail is in [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md),
[docs/DATABASE_OPERATIONS.md](docs/DATABASE_OPERATIONS.md) and [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md).

### Done
- Payload and Postgres are connected through the Local API only, with no Payload HTTP routes or admin UI.
  - The admin panel saves to the database, so changes survive reloads and redeploys.
  - The public pages read published versions from the database, with a 60-second ISR window plus on-demand
    revalidation after each admin write.
  - Scheduled versions go live with no admin action. Pages rendered shortly before a go-live are cached only until
    that moment.
- **Neon:**
  - The project has separate `production` and `preview` branches, with different credentials.
  - The previously exposed password has been rotated on both branches.
  - A restore branch was taken before the release.
- **Vercel:**
  - Production and Preview environment variables are set separately.
  - The build (`pnpm vercel-build`) runs migrations against the direct URL, seeds only an empty database, and fails
    a production build that has no database.
- **Hardening:**
  - Server-side HTML sanitising
  - Stale-save conflicts (409)
  - Advisory-locked writes
  - Atomic sign-in lockout
  - Upload signature checks
  - TLS `verify-full`
  - Dependency fixes
- **Tests:**
  - 111 of 112 Playwright tests pass on desktop and mobile, with 1 legitimate skip.
  - [.github/workflows/e2e.yml](.github/workflows/e2e.yml) runs the suite against each pull request's Vercel preview.

### Staff authentication (Phase 1)
- Sign-in order: private newsroom URL → Staff Access Key → email and password → Google Authenticator (when required).
- Invitation-only accounts with the roles Super Admin, Editor and Journalist. Passwords are hashed with Argon2id. Ten one-way-hashed recovery codes.
- Revocable database sessions: 8 h absolute, 30 min idle. Password reset by email. Append-only audit log. Offline owner recovery.
- Guides:
  - [AUTHENTICATION_GUIDE.md](docs/AUTHENTICATION_GUIDE.md): all staff.
  - [STAFF_MANAGEMENT_GUIDE.md](docs/STAFF_MANAGEMENT_GUIDE.md): Super Admins.
  - [ACCOUNT_RECOVERY_RUNBOOK.md](docs/ACCOUNT_RECOVERY_RUNBOOK.md): recovery.
  - [PHASE_1_ARCHITECTURE.md](docs/PHASE_1_ARCHITECTURE.md): design.
  - [PHASE_1_IMPLEMENTATION_REPORT.md](docs/PHASE_1_IMPLEMENTATION_REPORT.md): status and test results.

### Known limitations
- The Analytics screen shows generated sample numbers.
- The Bangla article bodies in the demo content are templated, not translated story by story.
- Production still signs in with the two shared keys until the owner activates staff authentication
  (`STAFF_AUTH_MODE` is `legacy`). Staff accounts, MFA and revocable sessions are deployed and tested on the preview.
- Media is stored in Postgres, with a 4 MB limit per file. Object storage would be better at scale.
- Content is stored as JSON in a generic `records` table, and each admin write loads the full record set. This suits
  hundreds of articles, not tens of thousands.
- The Payload CLI needs `"type": "module"` in `package.json` on Node 26.
- After an admin write or a scheduled go-live, Vercel's CDN can still send the previous version of a page once
  (`x-vercel-cache: STALE`) while it regenerates. Readers see the change within about a second.
- Uploads are served at their original size and format, not optimised.
- The site is an educational demo and stays `noindex`.
