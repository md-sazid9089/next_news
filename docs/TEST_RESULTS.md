# Test results, 22 December 2026

Nothing here ran against production. Browser suites ran on GitHub Actions against `next start` on Node 22 with a throwaway Postgres 17; staging was checked separately.

## Final automated run

Commit `53c9c48`: [CI](https://github.com/md-sazid9089/next_news/actions/runs/51090452197), [Node server tests](https://github.com/md-sazid9089/next_news/actions/runs/51090452353).

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Browser, staff accounts, part 1 | 83 | 0 | 6 |
| Browser, staff accounts, part 2 | 71 | 0 | 11 |
| Browser, shared keys (selected files) | 41 | 0 | 3 |
| **Browser total** | **195** | **0** | **20** |

The CI workflow (types, lint, unit tests, migrations, database integration) passed. It also covers the 11 new unit tests for the environment rules.

Skipped tests are not passes. The 20 are:

| Skipped | Count | Covered elsewhere |
|---|---:|---|
| Shared-key sign-in tests in the staff suite | 4 | The shared-key suite runs them |
| Photo tests that need a Cloudinary account | 3 | Upload, privacy and deletion were checked on staging. **Cropping, focal point and the usage panel were not retested** |
| Owner-recovery drill | 1 | Manual by design; last run 12 December 2026 |
| Tests that run on desktop only, not repeated on mobile | 12 | The desktop run passed |

Gaps that matter for production: staff sign-in with an authenticator and real email delivery have not run on Hostinger.

## Failures on the way, and what they were

| Run | Result | Cause |
|---|---|---|
| `d8c8d80`, shared keys | 26 passed, 4 failed, 12 skipped | A real fault: a page could stay stale after publishing. Fixed in `a563412`. One assertion about the 404 page's language was wrong and was reduced to the status |
| `a563412`, staff accounts | 148 passed, 4 failed, 17 skipped | Three expected an https site address and the test server had http. One needed Cloudinary. It exposed a real fault: photos above about 30 KB could not be stored when Cloudinary is absent. Fixed in `53c9c48` |

## Checked on Hostinger staging

Commit `53c9c48`, preview database, test records removed afterwards.

| Check | Result |
|---|---|
| Build | Preflight "All checks passed", completed in 1 min 2 s |
| Public pages in both languages, both sitemaps, health | 200; pages carry `noindex` |
| Internal admin route, unknown addresses, `/wp-login.php` | 404 |
| Newsroom sign-in by the owner, dashboard, session | Works (shared keys, as configured on staging) |
| Draft saved | Not public, and the homepage stayed cached |
| Publish EN, publish BN, breaking news, edit, new section and address, unpublish, delete | Each reached readers within 0.6 to 2.6 s, without a redeploy; the old address answers 404 |
| Photo through Cloudinary (`tnn/preview`) | Private before publishing, served after, 404 after deletion |
| Sign-in limit | Two attempts with different forged addresses counted against the same, real visitor address |
| Phone (375 px) and desktop layout | No sideways scrolling, no broken images, no console errors |
| Hostinger runtime log, last hour | 0 issues, 0 errors |

Not tested on Hostinger: staff-account sign-in with an authenticator, sending email, and scheduled publication. Staff sign-in and scheduling passed in the automated suites, which use a test outbox instead of real email. Staff sign-in is also a step in the production checklist before DNS changes.

## Dependency advisories

`pnpm audit --prod` lists two: `esbuild` (its development server) and `playwright` (its browser download). Neither runs on the website.
