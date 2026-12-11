# Security audit: backend integration (11 December 2026)

Scope: the admin authentication, the newsroom API, the database layer, media handling, public rendering, secrets and dependencies.

## Fixed in this release

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | Critical | Neon `production` password pasted into a chat. The `preview` branch inherited the same password. | Rotated `neondb_owner` on both branches. Verified the old password is rejected (`password authentication failed`). Vercel and the local env files were updated without printing values. |
| 2 | High | Article HTML was sanitised only in the browser. | Server allow-list sanitiser ([src/cms/sanitize.ts](../src/cms/sanitize.ts)) runs on save and again on render. It drops `script`, `style`, `iframe`, event handlers and `javascript:` links. Covered by `backend.spec.ts`. |
| 3 | High | Article JSON-LD could break out of its `<script>` tag. | `<` is escaped as `<`. |
| 4 | High | Admin data lived in browser memory, and any validation could be bypassed. | All writes go through `POST {adminPath}/api/content`, which checks: a valid signed session, the same origin, an allow-listed method, the input shapes, slugs, site-relative image paths, and `https:` or site-relative ad links. |
| 5 | High | Concurrent writes could overwrite each other. | One transaction per write plus `pg_advisory_xact_lock`. Saves from stale copies are rejected with 409 (tested). |
| 6 | High | Sign-in rate limit was per process and racy, so it reset on cold starts and parallel guesses could bypass it. | Lockout check, key check and failure count now run in one locked transaction, with counters stored in Postgres under a hashed IP. |
| 7 | Medium | Uploads were trusted by their declared MIME type, and media `src` could be edited to an external URL. | File signature checks; only JPEG, PNG, GIF, WebP, MP4 and WebM; 4 MB cap and 4.5 MB request cap; served with `nosniff` as `private, no-cache` with an ETag, never through the image optimiser, so a deletion takes effect on the next request (tested); stored `src` and `thumb` cannot be edited. |
| 8 | Medium | Unpublished or future content could be exposed. | Public pages are built only from versions with `status: published`. Scheduled versions turn public when their time passes, and pages cached shortly before are refreshed then (tested with early visitors, per language). A Bangla draft is never shown; the published English version is shown instead. Tested. |
| 9 | Medium | A production build could silently fall back to demo data. | Production builds fail without a database. At runtime a database error returns an error page, and ISR keeps serving the last good page. It never falls back to demo data. |
| 10 | Medium | `pg` treats `sslmode=require` loosely. | The URL is upgraded to `sslmode=verify-full`. |
| 11 | High (dependency) | `happy-dom` SSRF and import-alias advisories, via the unused Lexical editor. | Removed `@payloadcms/richtext-lexical` and the unused `@payloadcms/storage-s3`. |
| 12 | High (dependency) | `dompurify` template bypass, via Payload's admin UI (not served). | pnpm override to `dompurify ^3.5.0`. |
| 13 | Medium | The preview admin path was partly printed in a local terminal during testing. | Rotated in Vercel's Preview environment. The 5 superseded preview deployments that still accepted the old path were removed. The production path was not exposed. |

## Verified controls
- **Mock sign-in:** works only when `NODE_ENV === 'development'` and `TNN_ADMIN_DEV_MOCK_AUTH=true`.
  - On the preview, the development admin path returns 404 and the internal `/tnn-console-internal` returns 404.
- **Session cookies:** HttpOnly, `SameSite=Strict`, `Secure` in production, and scoped to the admin path.
  - They are HMAC-SHA256 signed, and the signature is compared in constant time.
  - The step cookie lasts 5 minutes and the session cookie lasts 8 hours.
- **Admin secrets stay on the server:**
  - The admin path and key hashes are read only in server code.
  - No `NEXT_PUBLIC_*` variable carries a secret. The only one added is a build flag, `NEXT_PUBLIC_LIVE_EDITION`.
- **Payload's own surfaces are closed:** its HTTP API and admin UI are not mounted, and every collection denies access through Payload's access control.
- **Health endpoint:** `/api/health` reports only `ok`, `not-configured` or `unavailable`, never error details or configuration.
- **Secrets in git:**
  - A scan of the commit and the full git history for `npg_` tokens and credentials in Postgres URLs found nothing.
  - The `.env*` files are git-ignored.

## Remaining risks (accepted for this release)
| Priority | Risk | Recommendation |
|---|---|---|
| P1 | Two shared admin keys, with no per-user identity, MFA or server-side session revocation. A stolen cookie stays valid for up to 8 hours. | Individual accounts, for example Neon Auth or Better Auth, with MFA. Store session IDs to allow revocation. Rotating `TNN_ADMIN_SESSION_SECRET` signs everyone out today. |
| P2 | `playwright <1.55.1` (high) and `esbuild <=0.24.2` (moderate) remain in tooling: the test runner, and the migration CLI through `drizzle-kit`. | Neither is deployed or reachable. Upgrade Playwright with the next test refresh. |
| P2 | The audit log stores a masked IP and the browser family only, kept as the latest 200 events. | Add retention and export if needed. |
| P2 | Each write loads every record, which suits about 100–1,000 articles. | Normalise the collections before content grows significantly. |
