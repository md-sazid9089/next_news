# The Next News: project status report

Audit time: 11 December 2026, about 10:15 UTC. Every figure below was re-checked against the repository, GitHub,
Vercel, Neon and the live site at that time. No secrets are included.

**Terms used below**
- **Implemented:** the code exists.
- **Tested:** an automated test passed against a deployment.
- **Deployed:** the code is running on Vercel.
- **Production-verified:** checked on www.nextnews.online.

## Update: 11 December 2026, final release

The current verdict and evidence are in [PRODUCTION_READINESS_REPORT.md](PRODUCTION_READINESS_REPORT.md): **COMPLETE,
about 97%, readiness 92/100, no P0 blockers.** Read the audit below as the earlier snapshot.

**Changes since the audit**
- **Production:** `b2fvghr3f`, deployed from `f39218e` (the merge of PR #3).
  - It passed a browser smoke test of publish, unpublish, republish, independent Bangla publishing, scheduled go-live
    and media deletion, with all QA content removed afterwards.
- **Browser publishing staleness explained.** Vercel's CDN answers one request with the previous copy (`STALE`)
  after an on-demand expiry, even after another client has already received the new page.
  - The app's invalidation was already immediate. The test was corrected to check in the browser, in existing and
    new sessions.
- **Scheduled go-live freshness fixed:** pages rendered before a go-live are cached only until it. Previously the
  cached 404 lasted up to 60 s.
- **Deleted uploads:** they no longer survive in Vercel's image cache or in readers' browsers. Uploads now skip the
  optimiser and are revalidated on every use.
- **Tests:** 111 of 112 passed, plus 1 legitimate skip and 0 failures.
  - Public tests ran in GitHub Actions.
  - The credentialed admin and backend tests ran locally against preview.
  - The earlier homepage and regional-search timeouts did not occur on a GitHub runner.
- **Security:** the partly exposed preview admin path was rotated, and the old previews that accepted it were removed.

## 1. Overall progress

| | Before this session | Now |
|---|---|---|
| Production site | Static demo (deployment `reu4iuzp2`), with no database and an admin panel only in browser memory | Database-backed site (deployment `ksi4keyn8`), with Neon `production` migrated and seeded |
| Backend code | Uncommitted, and the production build was unverified | Merged to `main` through PR #1 (merge commit `1c4b600`) |
| Credentials | Neon password exposed in a chat | Rotated on both branches; the old password is rejected |
| Tests against a deployment | None | Desktop: 51 passed, 1 failed, 4 not run. Mobile: not yet run. |

**Estimated completion: about 85%.** This is a judgement, not a measurement.
- **Done:** the backend, hosting, secrets and data work.
- **Open:**
  - a publishing cache bug
  - 4 backend tests not yet run
  - the mobile suite since the fixes
  - production admin sign-in and the publishing smoke test
  - a lint rerun

**Production readiness: 72 / 100.**
- **Gains:** the site is live and healthy, data is isolated per environment, the database has a backup branch, and
  the security hardening is in place.
- **Deductions:**
  - one confirmed P0-adjacent bug: a newly published story can show a 404
  - incomplete test coverage on deployments
  - production admin not exercised
  - shared-key authentication

**Completed in the latest session (11 December)**
1. Pinned functions to `sin1`, next to the Neon database.
   - Before: `iad1`, with each admin sign-in step taking 3–5 seconds.
   - After: production responses are tagged `bom1::sin1`, and health checks return in 0.3–0.8 seconds.
2. Fixed "In Case You Missed It", which was missing from database-backed homepages. The single-slot ID `missed-lead`
   never matched the lookup.
3. Restricted the cross-request content memo to build time, to avoid re-caching stale content.
4. Created Neon backup branch `backup-pre-release-2026-12-11`, taken from `production` before the release.
5. Wrote the deployment guide, database operations and security audit documents, and updated the README and
   progress log.
6. Removed one test article left behind by an earlier crashed test run on the **preview** database.
7. The owner merged PR #1 at 09:43 UTC. Vercel built production; the build ran migrations and seeded the empty
   production database.

## 2. Component status

| Component | Status | Evidence and notes |
|---|---|---|
| Public frontend | COMPLETE | Production-verified: `/` and `/bn` return 200, sections render including ICYMI, noindex is kept, and HTTP redirects to HTTPS with 308. |
| Admin panel | PARTIAL | Tested on the preview: sign-in, every module, the article editor, unsaved-change prompt, homepage manager, language manager and sign-out all pass. **Not verified in production:** the sign-in page returns 200 and the API returns 401 without a session, but nobody has signed in there yet. |
| Backend integration | PARTIAL | Deployed. One open bug: the 404 after publishing (section 5). |
| Authentication and security | PARTIAL | Signed, HttpOnly, SameSite=Strict cookies; lockout stored in the database; same-origin checks. Internal and dev admin paths return 404 in production. It still uses two shared keys, with no MFA or revocation. |
| Neon databases | COMPLETE | Branches `production` (default), `preview` and `backup-pre-release-2026-12-11` are all ready, with separate credentials. |
| Migrations and seeding | COMPLETE | Both databases are at `20261210_180601_initial`. Production was seeded once by the build (log: "Database seeded with demo content."). |
| Publishing and scheduled publishing | PARTIAL | Publishing saves correctly, but the public page returned 404 straight after publishing (desktop test failure, reproduced twice). The scheduled-publishing test has not run. |
| English and Bangla content | PARTIAL | 95 English and 95 Bangla versions are published in each database. The Bangla-draft privacy check is in the failing test and hasn't been reached. The i18n UI tests pass. The demo's Bangla bodies are templated, not translated. |
| Homepage management | PARTIAL | The admin homepage manager test passes. The test that keeps drafts private until the layout is published has not run. The ICYMI bug is fixed and verified. |
| Media management | PARTIAL | Implemented and deployed. The upload test has not run. `media_files` is empty in both databases, because seeded media uses bundled `/images` paths. |
| Automated testing | PARTIAL | Desktop: 51 passed, 1 failed, 4 not run. Mobile: not rerun since the fixes. |
| Vercel deployments | COMPLETE | Preview `c7zloqbt7` and production `ksi4keyn8` are both Ready. Rollback target: `reu4iuzp2`. |
| GitHub sync | COMPLETE | `main` is `1c4b600` and contains the feature branch tip `f27973f`. The local branch is in sync with origin. |
| Documentation | PARTIAL | README, BACKEND_PROGRESS, DEPLOYMENT_GUIDE, DATABASE_OPERATIONS, SECURITY_AUDIT and this report exist. `PRODUCTION_READINESS_REPORT.md` has **not** been written yet. |

## 3. Verification evidence

### Builds and static checks
- **Production build** on Vercel for `1c4b600`:
  - TypeScript finished in 10.5 s.
  - 197 static pages were generated.
  - "Build Completed".
- **Typecheck:** passed in that build.
- **Lint:** last passed on 10 December. It was **not rerun** after commits `11fa521` and `f27973f`, which changed
  `vercel.json` and `src/lib/content.ts`. The local `node_modules` lives in the stopped Docker volume.
- **`pnpm audit --prod`:** 2 advisories in tooling only, Playwright and esbuild (see SECURITY_AUDIT.md).

### Playwright: desktop, against preview `c7zloqbt7`
- Result: **51 passed, 1 failed, 4 did not run** out of 56.
- The failure: `backend.spec.ts:58`, "publishing, drafts, sanitising and unpublishing reach the public site", at
  line 81. The page returned 404 when 200 was expected.
- Not run, because the suite stops after a failure in serial mode:
  - scheduled publishing
  - stale-save conflict
  - homepage draft versus live
  - media upload
- The earlier run on deployment `ia3recmaz` failed 3 tests. The 2 ICYMI failures were fixed by `f27973f`.
- **Mobile project: not run** since the fixes. The earliest full-suite attempt was invalid: a path-conversion
  problem and worker crashes from memory exhaustion.

### Databases (read-only queries)
| | `production` | `preview` |
|---|---|---|
| Public tables | 10 | 10 |
| Articles, published EN / BN | 102 (95 / 95) | 102 (95 / 95) |
| Media / categories / tags / campaigns | 38 / 10 / 15 / 7 | 38 / 10 / 15 / 7 |
| Documents (settings, homepage, homepage-live) | 3 | 3 |
| Activity / auth events | 10 / 0 | 35 / 68 |
| `media_files` (uploads) | 0 | 0 |
| QA leftovers | 0 | 0 |

### Credentials
- `neondb_owner` was rotated on `production` and `preview`, and the old password fails authentication.
- Vercel holds 7 server-side variables scoped to Production and 7 scoped to Preview (branch
  `feature/backend-integration`), plus `NEXT_PUBLIC_SITE_URL`.
- No credentials were found in git history.

### Git and deployments
- **`main`:** `1c4b600`, the merge of PR #1 by the owner at 09:43:15 UTC.
- **Feature branch:** `f27973f`, contained in `main`.
- **Production:** `https://zippy-carbon-v09j4mq-ksi4keyn8-md-sazid9089s-projects.vercel.app`, serving
  www.nextnews.online.
- **Preview:** `https://zippy-carbon-v09j4mq-c7zloqbt7-md-sazid9089s-projects.vercel.app`.

### Live site (read-only)
| URL | Result |
|---|---|
| `/` | 200 in 1.4 s |
| `/bn` | 200 |
| `/business` | 200 |
| A sample article | 200 |
| `/search?q=tariff` | 200 |
| `/api/health` | `{"status":"ok","database":"ok"}` |
| `/tnn-console-internal` | 404 |
| `/newsroom-desk-dev` | 404 |
| Admin sign-in page | 200 |
| Content API without a session | 401 |

## 4. Remaining work

| Task | Priority | Status | Why it is unfinished | Depends on | Effort | Owner needed? |
|---|---|---|---|---|---|---|
| Fix the public 404 after publishing a story that was requested while still a draft | P0 | Bug confirmed on preview | Found in the last test run. The URL format is correct, so the likely cause is ISR caching the draft-time 404, which `revalidatePath('/[locale]','layout')` does not clear. Not yet confirmed. | None | 1–3 h | No |
| Run the 4 blocked backend tests: scheduling, conflict, homepage drafts, media | P0 | Not run | They run after the failing test in serial mode | P0 fix | 30 min | No |
| Run the mobile suite against the preview | P0 | Not run | Paused for the audit | None | 15 min | No |
| Production admin sign-in plus a publish-and-revert smoke test | P0 | Not done | Not done during the audit, which forbids writing to production | P0 fix | 20 min | No. The production keys are in the git-ignored `.env.vercel-production.local`. |
| Rerun lint on `main` | P1 | Not rerun | Docker is stopped | Docker or local install | 10 min | No |
| Write `PRODUCTION_READINESS_REPORT.md` | P1 | Pending | Waiting for final test results | Tests above | 30 min | No |
| Store the admin keys in a password manager and delete the local env files | P1 | Pending | Owner action | None | 10 min | Yes |
| Individual admin accounts with MFA and revocable sessions | P1 | Not started | Out of scope for this release | None | 1–2 days | Decision needed |
| Delete the backup branch after a stable week | P2 | — | Keep until production is stable | Stable production | 2 min | No |
| Upgrade Playwright (≥1.55.1) | P2 | — | Affects the dev tool only | None | 1 h | No |
| Normalise the data model and move media to object storage | P2 | — | Not needed at demo scale | None | 2–4 days | Decision needed |

## 5. Technical assessment

### Bugs and vulnerabilities
- **The 404 after publishing** (above).
  - Readers who requested a URL before it was published may get a 404 until the ISR entry refreshes, which should
    be about 60 seconds.
  - That 60-second self-heal is expected but not verified.
- **Admin authentication** uses two shared keys, with no per-user identity, MFA or session revocation.
  - Sessions last 8 hours.
  - Rotating `TNN_ADMIN_SESSION_SECRET` signs everyone out.
- There are no known exploitable issues in deployed code.
  - The remaining `pnpm audit` items are in tooling only.

### Architecture and technical debt
- Content is JSON in one generic `records` table. Each admin write loads and diffs every record. This is fine for
  about 1,000 articles, and slow beyond that.
- Media is base64 in Postgres, at most 4 MB per file. Object storage would cut database size and egress.
- Writes are serialised by one advisory lock. That is safe for a small newsroom, but it caps write throughput.
- Payload is used as a thin data layer. Its default `users` tables exist but are unused.

### Mocked or partial features
- **Analytics screen:** generated sample numbers.
- **Bangla article bodies:** templated demo text.
- **Admin dashboard activity:** demo seed entries plus real activity.
- **Email:** no adapter (Payload warning). Nothing sends email.

### Recommended after stabilisation
1. Add monitoring, such as Vercel log drains or uptime checks on `/api/health`.
2. Move to per-user authentication.
3. Normalise the data model and move media to object storage.
4. Run Playwright in CI against each preview deployment.

## 6. Next execution plan

**Essential for a stable release, in order**
1. Diagnose and fix the 404 after publishing on the preview, then deploy to preview.
2. Rerun the full desktop and mobile suites against the preview: 112 tests, none failing.
3. Rerun lint, then merge to `main`. The merge needs the owner, or the existing authorisation.
4. Verify production:
   - health
   - `/` and `/bn`
   - admin sign-in
   - publish a test story, check it appears publicly, revert it and confirm it is removed
   - rollback target available (`reu4iuzp2`)
5. Write `PRODUCTION_READINESS_REPORT.md` with the final results, then commit.

**Optional future work**
- Per-user authentication with MFA.
- Object storage for media.
- A normalised schema.
- Real analytics.
- Translated Bangla bodies.
- Tests in CI.
- Monitoring and alerts.
