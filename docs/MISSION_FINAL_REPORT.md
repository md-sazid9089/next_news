# The Next News: autonomous mission, final report (12 Dec 2026)

Evidence lives in [MASTER_PROJECT_CONTEXT.md](MASTER_PROJECT_CONTEXT.md) §10–13. No credentials appear here.

## 1. Overall status: READY FOR OWNER ACTIVATION

Phases 1–3 are implemented and tested on the branch preview. Production still runs `main` in `legacy` mode. Two steps need the owner: activation (enrolling MFA personally), then approving the release to `main`.

| | Implemented | Tested | Deployed | Production-verified |
|---|---|---|---|---|
| Phase 1 auth & security | Yes | Unit, integration, staff E2E, recovery drill | Preview (staff mode); production code present in legacy mode | No (waits for owner enrolment) |
| Phase 2 editorial workflow | Yes | Workflow E2E 5/5, editor E2E 4/4 | Branch preview only | No |
| Phase 3 Cloudinary | Yes | Unit, live account check, browser upload E2E | Branch preview; production keys present | No |

## 2. Phase 1: authentication and security

- **Done:** per-user accounts, roles enforced on the server (deny by default), TOTP and recovery codes, password reset, invitations, revocation, audit log, offline recovery.
- **Recovery drill:** passed on the preview test Super Admin. It found a real bug: `payload run` dropped `--flag value` options, so the documented recovery and bootstrap commands could not work. Options are now written `name=value`, and the runbooks are updated.
- **Remaining:** owner activation (`transition` → enrol → `staff`), then turn on `EMAIL_TRANSPORT=resend` in production.

## 3. Phase 2: editorial workflow and bilingual publishing

- **Done:**
  - States: In Review and Changes Requested (feedback required).
  - The editor publishes the exact text they reviewed; a stale copy gets 409.
  - Publish Both, revision history with restore, and notifications.
  - Review queue that updates itself.
  - Breaking news: the writer requests it, the editor turns it on, and it can expire.
  - Share panel (manual Facebook share only), plus article OG data and hreflang.
  - A Bangla page with no Bangla version shows a notice instead of English text.
  - Body editor: images, tables, YouTube and Facebook embeds, find and replace, full screen, and a mobile More menu.
- **Remaining:**
  - The main editor uses language tabs. Side-by-side editing exists on the Languages screen.
  - Media Library: crop and focal point, EN/BN captions.

## 4. Phase 3: Cloudinary media

- **Done:**
  - Signed direct uploads from the browser; files are verified before they are recorded.
  - Assets are private (authenticated type); readers only get images used by published stories.
  - Signed responsive variants (w320–1600 and an OG size) with `f_auto` and `q_auto`.
  - Body images get a `srcset`.
  - Deleting is safe: it refuses images still in use and removes the Cloudinary copy.
  - Upload limit: 60 per hour per user.
- **Remaining:**
  - Migrate old Postgres uploads.
  - Show the usage panel in the UI.
  - Measure LCP and CLS.

## 5–6. Exact test results (latest runs)

| Suite | Result |
|---|---|
| Unit (`pnpm test:unit`) | 32/32 |
| Typecheck and lint | Clean |
| Workflow E2E (preview `c3yoekc06`) | 5/5. Publish call 363–368 ms; public page live after 1.7–1.8 s |
| Editor and media E2E (preview `p53h6vl4p`) | 4/4. Browser upload to library about 5.3 s; drafts 404 for readers; stripped iframe, script and outside image; deleted image returns 404 |
| Recovery drill (preview database) | 1/1. Session revoked, link works once, old password refused, re-enrolment forced, audit event recorded |
| Earlier Phase 1 staff E2E | 22 passed, 2 skipped |

## 7. Resend and DNS

- `auth.nextnews.online` is verified (Tokyo region).
- Records at Hostinger: DKIM TXT, `send.auth` and `rsend.auth` CNAMEs, and DMARC `p=none`.
- A real email was delivered (sent and delivered events).
- Keys exist for both the preview and production. Production sending is off until activation.

## 8. Cloudinary measurements (live account)

| Original | Stored master | Variants |
|---|---|---|
| 4032×3024 JPEG, 1.80 MB | 2400×1800, 407 KB (−77%) | w480 39 KB · w768 82 KB (WebP) · w1200 149 KB (WebP) · OG 119 KB |

- First transform takes 0.5–0.7 s; cached responses 36–82 ms.
- AVIF was not served on this account.
- A tampered ticket and an unsigned URL both return 401.

## 9. Deployments

- **Branch preview:** current at `c56369e`, with staff mode, test email and Cloudinary.
- **Production:**
  - Runs `main` at `75ed9ad` (PR #6), `legacy` mode, noindex kept.
  - `CLOUDINARY_*`, Resend, `OWNER_EMAIL` and `AUTH_EMAIL_REPLY_TO` are set and unused until the release.

## 10. Git

- **Branch:** `claude/project-thread-zgieze`. No PR is open, nothing was merged to `main`, and auto-merge is off.
- **Commits:** `198273e` `2eb91c2` `f7b6677` `6d185d3` `eb1d1cc` `e4eac33` `b00b8b0` `4b8e985` `a744451` `4e12e8f` `6d1bde1` `ddcafc7` `488f7ca` `c56369e`, plus this report.
- **`main` protection:** the `playwright` check is required, and force-push and deletion are blocked.

## 11. Security findings this session

- **Fixed:** the offline recovery and bootstrap options were silently ignored (described above).
- **Fixed:** the public image route did not see body images.
- **Incident:** a 6-character fragment of the preview E2E test password was printed to my terminal once. It is test-only. Rotating it is recommended.
- **Accepted:** Cloudinary delivery is cached `private, immutable` for 30 days, so a browser that already loaded a deleted image may still show it from its own cache.

## 12. Remaining issues

- **P0 (until activation):** production still uses the two shared keys.
- **P1:** none open in code.
- **P2:**
  - Migrate old uploads.
  - Measure LCP and CLS.
  - Media Library crop, focal point and EN/BN captions.
  - Usage panel.
  - Playwright 1.49 in tooling (not deployed).
  - Whole-table writes suit up to about 1,000 articles.

## 13. Extra cost

None. Vercel Hobby, Neon free, Resend free and Cloudinary free tiers only.

## 14. Owner actions

1. **Activation.** Set `STAFF_AUTH_MODE=transition`, run `pnpm staff:admin bootstrap-owner link-file=./owner-activation.txt`, enrol Google Authenticator yourself, then switch to `staff` and set `EMAIL_TRANSPORT=resend`. See `PHASE_1_IMPLEMENTATION_REPORT.md` §8.
2. **Release.** Approve a release PR to `main` after activation.
3. **Housekeeping.**
   - Rotate the preview E2E test password.
   - Delete unused Resend keys (`tnn-preview-sending`, `-v2`).

## 15. Handoff

[docs/MASTER_PROJECT_CONTEXT.md](MASTER_PROJECT_CONTEXT.md). `CLAUDE.md` points to it.
