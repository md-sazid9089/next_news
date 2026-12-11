# Production readiness report (11 December 2026, final)

**Verdict: COMPLETE for this release. No P0 blockers remain.** Production runs the fixes and has passed browser-level
publishing, scheduling and media checks.
- **Completion:** about 97%.
- **Readiness:** 92 / 100. The remaining points cover shared admin keys without MFA and the credentialed tests not yet
  running in CI.

## Deployments
| | Commit | Deployment | State |
|---|---|---|---|
| Production (www.nextnews.online) | `f39218e`, the merge of PR #3 | `b2fvghr3f` | Live and verified |
| Preview (`feature/backend-integration`) | `c811fdd` | `1f9x3mchv` | CI target (through the branch URL) |
| Preview | `180cc77`, same app code as `c811fdd` | `ohezw33w0` | Credentialed test target |
| Rollback target | `82bdf92` | `idi1af9l0` | Previous production; same database schema |
| Last-resort rollback | — | `reu4iuzp2` | Static demo, no database |

Neon: `production` (default branch), `preview`, and the restore point `backup-pre-release-2026-12-11`. No migration
was added in this release.

## Root causes and fixes
| Problem | Root cause (evidence) | Fix | Commit |
|---|---|---|---|
| The publish test failed in the browser after an HTTP poll had already seen the new page | **Vercel's CDN serves one `STALE` response after an on-demand expiry.** One URL was traced through 8 access paths with Chromium network events. Separately, 2 s after each write, in all 3 phases and independent of compression variant and edge node: request 1 `REVALIDATED` (fresh), request 2 `STALE` (the previous version), then `HIT` (fresh). The HTTP poll used up the fresh response, so the browser got the stale one. The app already asks for immediate expiry: `revalidatePath` without a profile is `{ expire: 0 }`. **Ruled out:** the browser cache (Chromium revalidated with `If-None-Match`; the 304 or old body came from the CDN's stale entry), service workers, prefetching and the Router Cache. | The test now checks visibility by loading the page in the browser. It reads the status when the navigation commits, in the reader's existing session and in a new one, bounded at 5 s. | `77d2545`, `c811fdd` |
| A scheduled story's URL visited before go-live kept returning 404 for up to 60 s | Nothing invalidates the cache at go-live, so the cached 404 lived out its 60 s lifetime. | A page rendered within 60 s of a scheduled go-live is cached only until that moment: `unstable_cache` with a `revalidate` shortens the lifetime of the page being rendered ([src/lib/content.ts](../src/lib/content.ts)). **Measured on preview:** 404 cached at T−18 s, `STALE` at T+1.8 s, the story at T+3.1 s. **Production:** the story was visible in the browser 0.59 s after go-live. | `77d2545` |
| Deleted uploads were still shown | Readers loaded uploads through `/_next/image`, which Vercel cached as `public, max-age=31536000`. On preview it returned 200 (`HIT`) after deletion. Browsers also kept `/media/*` for a year (`private, max-age=31536000, immutable`). | Uploads skip the image optimiser ([src/lib/uploads.ts](../src/lib/uploads.ts)). `/media/*` is sent as `private, no-cache` with the upload id as ETag: a 304 while the file exists, and a 404 on the next request once it is deleted. | `77d2545` |
| Homepage-scroll and regional-search timeouts | This machine: 7.5 GB RAM with about 400 MB free; page loads took 13–98 s. The same tests passed on a GitHub runner on both viewports, regional search in 2.3–3.3 s. | No app change. CI now runs the suite. | `180cc77` |
| ICYMI lead missing | The slot lookup matched only numbered IDs. | Also match an ID equal to the prefix. | `f27973f` (earlier) |
| Slow sign-in and writes | Functions ran in `iad1`, far from the database in Singapore. | `regions: ["sin1"]` | `11fa521` (earlier) |

**Documented limits**
- After an admin write, or at a scheduled go-live, the first request to reach a page's expired copy can still
  receive the previous version once, while the page regenerates. Measured: fresh within 0.4–1.3 s of a write
  in the browser.
- Go-live expiry is rounded up to the whole second.
- Uploads are no longer resized or converted to AVIF or WebP, and each view revalidates with a 304.

## Test results (Playwright 1.49, Chromium, desktop 1440 px and mobile 390 px)
| Suite | Where | Target | Passed | Failed | Skipped |
|---|---|---|---|---|---|
| Public site: homepage and i18n, 76 tests | GitHub Actions run 48786104471 | Preview of `c811fdd` | 75 | 0 | 1 (a desktop-only hover test, on mobile) |
| `admin.spec.ts`, 24 tests | Local | Preview `ohezw33w0` | 24 | 0 | 0 |
| `backend.spec.ts`, 12 tests | Local | Preview `ohezw33w0` | 12 | 0 | 0 |
| **All 112** | | | **111** | **0** | **1, legitimate** |

- In CI the 36 credentialed tests were skipped, because no repository secrets are set. They ran locally against the
  same application code.
- `backend.spec.ts` covers:
  - publish, unpublish and republish, in an existing session and a new one
  - independent EN and BN publishing
  - scheduled go-live, per language, for early visitors
  - stale-save rejection (409)
  - homepage drafts
  - media rendering, sniffing and deletion for a reader who had loaded the upload
- **Lint and typecheck:** pass on `c811fdd`.
- **Production builds** (migrate, typecheck, 197 pages) passed on Vercel for `180cc77`, `c811fdd` and `f39218e`.

## Production verification (www.nextnews.online, `b2fvghr3f`)
- **Pages:**
  - `/`, `/bn`, `/business`, an article in EN and BN, `/search` and `/api/health` all return 200.
  - Health reports `{"status":"ok","database":"ok"}`.
  - HTTP and the apex domain redirect to `https://www.nextnews.online/` with 308.
  - Pages carry `<meta name="robots" content="noindex, nofollow">`.
  - Functions run in `sin1`.
  - The domain serves the new build: its static asset fingerprint matches `b2fvghr3f`.
- **Admin:**
  - Two-step sign-in works with the production keys.
  - Mock sign-in is off: the development path returns 404.
  - `/tnn-console-internal` returns 404.
  - The content API returns 401 without a session.
- **Browser smoke test with a unique QA story and upload: 15 of 15 passed.**
  - draft URL: 404
  - publish: existing session 0.79 s, new session 0.41 s
  - unpublish: 0.81 s and 0.62 s
  - republish: 0.63 s and 0.70 s
  - Bangla published independently, and English readers kept the English story
  - scheduled go-live: visible 0.59 s after its time
  - upload served as `private, no-cache`; a disguised script rejected with 400
  - deleted upload: 404 for the reader who had loaded it
  - QA story deleted, and its URL returns 404
- **Database:**
  - Production: 102 articles, 0 QA rows, 0 stored files.
  - Preview: 102 articles after removing one leftover from an earlier crashed diagnostic run.
  - They use different endpoints (`ep-shy-unit-…` and `ep-bold-shape-…`).
- **Logs:** no errors in a live sample.

## Security
- **Preview admin path rotated.**
  - The new value is only in Vercel's Preview environment and the local env file.
  - The 5 superseded previews that still accepted the old path were removed.
  - The production path was never exposed and is unchanged.
- **Staged diffs:** scanned against every local secret value before each commit, with 0 matches.
- **Repository secrets:** the end-to-end workflow can use preview credentials as repository secrets, but they were not
  added. That is an owner decision.

## Remaining
| Priority | Task |
|---|---|
| P0 | None |
| P1 | Per-user admin accounts with MFA and revocable sessions |
| P1 | Add the preview credentials as repository secrets, so CI also runs the 36 credentialed tests |
| P2 | Move uploads to object storage with CDN purge on delete, so they can be optimised again |
| P2 | Upgrade Playwright; normalise the schema; add monitoring and alerting; approve the esbuild build scripts in pnpm |

## Owner actions
- Store the admin keys (`.env.vercel-production.local`, `.env.preview.local`) in a password manager, then delete
  the files. They were kept so that the only copy is not lost.
- Optional: add `PREVIEW_ADMIN_PATH` (the `TNN_ADMIN_PATH` value in `.env.preview.local`), `PREVIEW_ADMIN_ACCESS_KEY`
  and `PREVIEW_ADMIN_SUPER_KEY` as GitHub repository secrets, so that CI runs the admin and backend tests too.
