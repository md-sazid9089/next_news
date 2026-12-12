# Security audit

## Phase 1: staff authentication (12 December 2026)

Scope: the new staff sign-in, account security, staff and key management, recovery, RBAC on the newsroom API and console, and the offline administration command. The design is in [PHASE_1_ARCHITECTURE.md](PHASE_1_ARCHITECTURE.md).

### Controls verified by tests

| Control | Evidence |
|---|---|
| Staff Access Key required before any password check, including direct API calls; grants single-use, 5 minutes, 5 password attempts, never valid for content | Integration (concurrent redemption), Playwright (`signin` without a grant, key not usable on `/api/content`) |
| Keys, tokens and recovery codes stored only as keyed or one-way digests; TOTP secrets AES-256-GCM-encrypted and bound to the user | Integration (audit/DB scan finds no secret values) |
| Argon2id; 15–128 characters with no truncation; common, personal, repetitive and breached (HIBP k-anonymity) passwords refused | Unit |
| TOTP code replay refused atomically; recovery codes single-use under concurrency | Integration |
| Generic answers: wrong password and unknown account give the same status, body shape and message | Playwright |
| Reset links: 256-bit, single-use, 15 minutes, in the URL fragment; opening the link (mail scanner) does not use it; reset revokes sessions, keeps MFA, does not sign in, never reactivates suspended accounts | Integration and Playwright (opened on a second device) |
| Invitation role and email fixed server-side; Staff Access Key required to accept | Playwright |
| Sessions: 8 h absolute, 30 min idle, 5 min freshness for sensitive actions; revocation effective on the next request; database errors fail closed | Integration and Playwright |
| Deny-by-default RBAC on every content method and console page; journalist ownership enforced server-side | Playwright (journalist, editor and super admin, desktop and mobile) |
| Last active Super Admin and last active key cannot be removed | Integration |
| Audit log append-only (trigger), allow-listed metadata only | Integration |
| Sensitive pages: `no-store`, `no-referrer`, `noindex`, `DENY` framing; recovery pages do not reveal the private path | Playwright |
| Legacy shared-key endpoints return 404 in `staff` mode | Playwright |

### Findings during Phase 1

| # | Severity | Finding | Resolution |
|---|---|---|---|
| P1-1 | Medium (operational) | A Windows (CRLF) env file gave the offline command a pepper with a trailing carriage return, so keys it created never matched on Vercel. | Secrets are now trimmed when read (unit test). Local env files were normalised. The affected preview test key was retired. |
| P1-2 | Low (process) | PR #5 was merged to `main` before the owner-enrollment checkpoint, so production deployed Phase 1 code and ran the additive `staff_auth` migration without a fresh Neon backup branch. | Production stays in `legacy` mode, so behaviour is unchanged (smoke-tested). The migration creates only the separate `staff_auth` schema; content tables were not touched. Point-in-time restore remains available. |
| P1-3 | Info | The Playwright helper read Next.js's empty `role=alert` route announcer. | Test-only fix. |

### Remaining risks

| Priority | Risk | Recommendation |
|---|---|---|
| P0 (until activation) | Production still uses the two shared keys (no per-user identity or MFA). | Owner activation: `transition` → enroll → `staff` ([DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md#staff-authentication-rollout)). |
| P1 | No verified email domain yet, so production cannot send invitations, reset links or security notices. | Owner: Resend account and the `auth.nextnews.online` DNS records at Hostinger (free tier). Until then `--link-file` covers owner activation and recovery. |
| P2 | If Have I Been Pwned is unreachable, a password that passes the offline checks is accepted, and the outage is audited (`password.breach-check-unavailable`). | Accepted: failing closed would block resets during an outage. |
| P2 | Email is sent with `after()` (best-effort, no queue); failures are audited as `email.failed`. | Accepted for a single newsroom on the free tier. |
| P2 | The Staff Access Key is shared. | Rotate when staff leave; it is defence in depth in front of individual accounts. |

The rest of this file is the earlier backend integration audit.

---

## Backend integration (11 December 2026)

Scope: the admin authentication, the newsroom API, the database layer, media handling, public rendering, secrets and dependencies.

### Fixed in this release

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

### Verified controls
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

### Remaining risks (accepted for this release)
| Priority | Risk | Recommendation |
|---|---|---|
| P1 (addressed by Phase 1; open until owner activation) | Two shared admin keys, with no per-user identity, MFA or server-side session revocation. A stolen cookie stays valid for up to 8 hours. | Individual accounts, for example Neon Auth or Better Auth, with MFA. Store session IDs to allow revocation. Rotating `TNN_ADMIN_SESSION_SECRET` signs everyone out today. |
| P2 | `playwright <1.55.1` (high) and `esbuild <=0.24.2` (moderate) remain in tooling: the test runner, and the migration CLI through `drizzle-kit`. | Neither is deployed or reachable. Upgrade Playwright with the next test refresh. |
| P2 | The audit log stores a masked IP and the browser family only, kept as the latest 200 events. | Add retention and export if needed. |
| P2 | Each write loads every record, which suits about 100–1,000 articles. | Normalise the collections before content grows significantly. |
