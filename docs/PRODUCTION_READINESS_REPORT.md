# Production readiness report (11 December 2026)

**Verdict: PARTIAL. Production is live and verified at the HTTP level. One browser-level test remains open.**
- **Completion:** about 90%.
- **Readiness:** 80 / 100.

## Deployments
| | Commit | Deployment | State |
|---|---|---|---|
| Production (www.nextnews.online) | `1c4b600`, the merge of PR #1 | `ksi4keyn8` | Live |
| Preview (`feature/backend-integration`) | `198a167` | `7c8yirc5o` | Ready. Adds the media cache fix, which is not yet on `main`. |
| Rollback target | — | `reu4iuzp2` | Static demo, no database |

Neon: `production` (default branch), `preview`, and the restore point `backup-pre-release-2026-12-11`.

## Bugs fixed today
| Bug | Root cause | Fix | Commit |
|---|---|---|---|
| "In Case You Missed It" missing | The slot lookup matched only numbered IDs (`prefix-N`), so the single slot `missed-lead` was never found | Also match an ID equal to the prefix | `f27973f` (in production) |
| Sign-in and writes were slow (3–5 s per step) | Functions ran in `iad1` while Neon is in Singapore | `regions: ["sin1"]` | `11fa521` (in production) |
| Stale page after publish or unpublish (reported as a "persistent cached 404") | Next.js applies `revalidatePath` from a route handler just after the response, and Vercel then purges the CDN. Measured over HTTP: the first request 0.09–0.16 s after the write gets the old copy, and fresh content follows at 0.36–0.89 s. **It is not persistent.** | Cross-request content memo limited to build time. The tests now poll for a bounded time. | `f27973f` and `198a167` |
| Deleted uploads still served | `/media/*` was sent as `public, max-age=1y, immutable`, so the CDN kept a copy | `private, max-age=1y, immutable`: browsers keep it, the CDN does not | `198a167` (preview only) |

## Test results (Playwright 1.49, Chromium, desktop 1440 px and mobile 390 px)
| Run | Target | Passed | Failed | Skipped | Not run |
|---|---|---|---|---|---|
| Full suite, 112 tests | Preview `c7zloqbt7` | 99 | 4 | 1 | 8 |
| `backend.spec`, without the publish test, both viewports | Preview `7c8yirc5o` | 10 | 0 | 0 | 0 |
| `backend.spec`, publish test, both viewports | Preview `7c8yirc5o` | 0 | 2 | 0 | 8 (serial; run separately above) |

**The 4 failures in the full run**
- The publish test, desktop and mobile. Still open (see below).
- `homepage.spec` scroll timeout, desktop.
- Mobile regional-search URL timeout.

The last two coincided with severe memory pressure on the test machine: page loads took 13–98 s, and less than
700 MB of RAM was free. They passed in other runs, such as the 51 of 56 desktop run. They are suspected to be
environmental, but this is **not confirmed**.

**The 10 passing backend tests on desktop and mobile**
- API: anonymous request → 401, cross-site → 403, unknown method → 400.
- Scheduled publishing goes live with no admin action.
- A save from a stale copy is rejected with 409.
- Homepage draft and live layouts stay separate.
- Media: upload, serving, locked `src`, fake PNG rejected, and **404 after deletion**.

**Open: the publish test**
- Over HTTP, the status reaches the expected value within 5 s, on both preview and production.
- A long-lived browser tab that then loads the same URL still gets the previous status, in both directions.
- Fresh HTTP clients, including ones sending browser headers and the old ETag, get fresh content.
- The cause is not identified yet. Suspects: browser connection or cache behaviour on a heavily loaded machine.

**Static checks**
- Lint: pass. Typecheck: pass. Both run in Docker on `198a167`.
- Vercel production build of `1c4b600`: TypeScript passed and 197 pages were generated.

## Production verification (www.nextnews.online)
- **Pages:**
  - `/`, `/bn`, `/business`, an article, `/search` and `/api/health` all return 200.
  - Health reports `{"status":"ok","database":"ok"}`.
  - HTTP redirects to HTTPS with 308.
  - ICYMI renders in both languages.
  - Pages are `noindex, nofollow`.
- **Admin:**
  - Two-step sign-in works with the production keys.
  - Mock sign-in is off: `/newsroom-desk-dev` returns 404.
  - `/tnn-console-internal` returns 404.
  - The API returns 401 without a session.
- **Publishing smoke test:** a uniquely named QA story was visited as a draft (404), published (public within
  0.65 s), unpublished (404 within 0.89 s), republished (within 0.85 s), then deleted.
  - Production has 102 articles and 0 QA rows.
- **Isolation:** production runs on endpoint `ep-shy-unit-…` and preview on `ep-bold-shape-…`, with different
  credentials. The exposed password was rotated and is rejected.
- **Logs:** no errors in a 45-second live log window. This is a short sample.
- **Functions:** run in `sin1`.

## Remaining
| Priority | Task |
|---|---|
| P0 | Explain and resolve the publish test's browser-level staleness, or prove it is a test-environment artefact on a machine with enough memory or in CI |
| P1 | Merge `198a167` (media cache fix) to `main` once the P0 test is resolved, then verify production |
| P1 | Rerun the full 112-test suite on a machine with enough memory |
| P1 | Per-user admin accounts with MFA and revocable sessions |
| P2 | A scheduled story whose URL was requested before go-live can return the cached 404 for up to the 60-second ISR window |
| P2 | Upgrade Playwright; normalise the schema; move media to object storage; add monitoring |

## Owner actions
- Store the admin keys (`.env.vercel-production.local`, `.env.preview.local`) in a password manager, then delete
  the files.
- Optionally rotate the **preview** admin path (`TNN_ADMIN_PATH`, Preview scope). Part of it was printed in a local
  terminal error during testing. The production path is different and was not exposed.
