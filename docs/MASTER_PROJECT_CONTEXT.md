# The Next News: master project context

Read this first. It is the resumable handoff for any future Claude or Codex session. **No secrets belong in this file.**

Last updated: 12 December 2026 · Branch `claude/project-thread-zgieze` · see `git log -1` for the commit.

## 1. Product

A Facebook-first English/Bangla news portal for a small newsroom: fast publishing, a simple mobile-friendly console, and minimal running costs (free tiers only).

Daily flow: **Journalist writes → Submit for review → Editor reviews → Approve & Publish → public site → share on Facebook.** Editors and Super Admins can also write and publish directly.

## 2. Architecture

| Layer | What |
|---|---|
| App | Next.js 16 App Router, React 19, TypeScript. Deps live in a Docker volume: run tools with `docker compose run --rm --no-deps app pnpm <script>`. |
| Content | Payload 3.95 Local API only (no Payload HTTP/admin). Records are JSON rows in `records` (kinds: article, media, category, tag, campaign, activity, doc, revision, notification). |
| Staff auth | `src/staff/*`, Postgres schema `staff_auth`. Flow: private URL → Staff Access Key → email + password → TOTP → role console. |
| Database | Neon Postgres: separate `production` and `preview` branches. |
| Hosting | Vercel project `zippy-carbon-v09j4mq`, functions in `sin1`. `pnpm vercel-build` migrates and then builds. |
| Email | Resend, domain `auth.nextnews.online` (region ap-northeast-1). |
| Media | Cloudinary cloud `cdi9hxgw`. New uploads go there; older uploads stay in Postgres and are served from `/media/*`. |
| DNS | Hostinger (nameservers `*.dns-parking.com`). |

## 3. Key decisions

- **Auth.** A custom layer on vetted libraries rather than Better Auth (see `PHASE_1_ARCHITECTURE.md`). The mode is `STAFF_AUTH_MODE` (`legacy`/`transition`/`staff`). Production is unset, so it runs `legacy`.
- **Translation.** Manual bilingual entry only, with no translation APIs. Each language version has its own status and is published on its own.
- **Statuses.** `draft`, `ready` (shown as **In Review**), `changes_requested`, `scheduled`, `published`, `archived`.
- **Exact-revision publishing.** The server owns each version's `updatedAt`, which moves only when that version's text changes. `setVersionStatus(id, lang, status, scheduledFor, expectedUpdatedAt, note)` refuses with a 409 if the text changed after the reviewer opened it.
- **Revisions.** Every save that changes a version's text stores the replaced text as a `revision:<article>:<lang>:<ts>` row. Restore loads that text into the editor as an unsaved edit, so history is never erased.
- **Notifications.** `notification:*` rows are written on submit (to editors), changes requested (to the owner) and publish (to the owner). The review queue polls at 3–15 s, adaptively, and pauses while the tab is hidden. No socket service is used.
- **Cloudinary.**
  - Signed direct upload of one server-chosen `authenticated` asset (`tnn/<env>/cl-<uuid>`), with a format allow-list, a 2400 px master, `overwrite=false` and 60 tickets per user per hour.
  - The server then reads the asset back from the Admin API and stores only metadata in Neon.
  - Delivery goes through `/img/<id>/<variant>`, which 302-redirects to a signed `f_auto,q_auto` variant. Readers get only images used by a published article. Staff use `{admin}/api/img/...`, which checks the session.
  - Variants are `w320 w480 w640 w768 w1200 w1600 og` (og is a 1200×630 JPEG).
- **Images.** `SmartImage` gives Cloudinary images a srcset of the fixed variants, so Vercel's optimiser never re-encodes them.
- **Breaking news.** `article.breaking`. A save can only raise or withdraw `requested`. `setBreaking(id, active, expiresAt?)` (editors only) shows a published story in the banner under the header (`BreakingBanner`), optionally for up to 7 days. Changes go into activity history, and expiry refreshes pages like a scheduled go-live.
- **Missing translations.** The Bangla site no longer shows the English story in place of a missing Bangla version. `/bn/...` shows a "not yet available in Bangla" notice that links to the English story. hreflang lists only published languages.
- **Media deletion.** Refused while any article uses the image. The Cloudinary copy is destroyed with `invalidate=true` inside the write transaction, so a failed delete can be retried.

## 4. Important files

`src/cms/newsroom.ts` (server rules) · `src/admin/data/logic.ts` (status logic) · `src/staff/rbac.ts` (permissions) · `src/admin/screens/{EditorScreen,QueueScreen}.tsx` · `src/admin/components/editor/PublishTools.tsx` (share panel, revisions) · `src/lib/cloudinary.ts` · `src/lib/imageRedirect.ts` · `src/app/img/[id]/[variant]/route.ts` · `src/cms/cloudMedia.ts` · `src/components/common/SmartImage.tsx` · `src/lib/seo.ts`

## 5. Status

| Phase | Implemented | Tested | Deployed |
|---|---|---|---|
| 1 Auth & security | Yes (earlier sessions) | Unit 28/28. Earlier staff E2E: 22 passed, 2 skipped. | Preview yes. Production code is present but in `legacy` mode. |
| 2 Editorial workflow | Review workflow, Publish Both, revisions, notifications, queue polling, Facebook share panel, article OG/hreflang | Typecheck and lint clean, unit tests. **No new E2E yet.** | Branch preview |
| 3 Cloudinary | Signed upload, verification, private drafts, responsive delivery, safe delete | Unit tests (including Cloudinary's documented signature vector). Live upload, verification, variants and deletion checked against the real account (§10). Browser upload through the console not yet E2E-tested. | Branch preview (falls back to Postgres uploads) |

**Not done yet (honest list):**
- Rich-text editor upgrade: images in body, tables, embeds, find/replace, fullscreen (Phase 2 §12).
- Side-by-side EN/BN editor layout.
- Media Library: crop/focal point, EN/BN captions, usage references.
- Migration of old Postgres uploads to Cloudinary.
- Cloudinary usage panel (`usage()` exists but is not shown in the UI).
- Performance measurements.
- Preview emergency recovery drill.
- - New Playwright specs for Phases 2 and 3.

## 6. Environment variable names (values only in Vercel / git-ignored `.env*.local`)

`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `PAYLOAD_SECRET`, `TNN_ADMIN_PATH`, `TNN_ADMIN_SESSION_SECRET`, `TNN_ADMIN_ACCESS_KEY_SHA256`, `TNN_SUPER_ADMIN_KEY_SHA256`, `NEXT_PUBLIC_SITE_URL`, `STAFF_AUTH_MODE`, `STAFF_KEY_PEPPER`, `MFA_ENCRYPTION_KEY`, `AUTH_ORIGIN`, `OWNER_EMAIL`, `EMAIL_TRANSPORT`, `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `AUTH_EMAIL_INVITE_FROM`, `AUTH_EMAIL_REPLY_TO`, `EMAIL_ALLOWED_RECIPIENTS`, `E2E_MAILBOX_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER`.

Preview variables are scoped to the git branch. `claude/project-thread-zgieze` has a copy of the `feature/phase-1-auth-security` preview set, plus `AUTH_EMAIL_REPLY_TO` and `CLOUDINARY_CLOUD_NAME`.

## 7. Guardrails

- GitHub `main` is protected: the `playwright` check is required and force-push and deletion are blocked. Admins can still bypass it. Auto-merge is disabled. PRs #5 and #6 were merged by the owner's own account, not by automation.
- Production auth cutover needs a deliberate env change (`STAFF_AUTH_MODE`) plus a redeploy. Merging code alone does not cut over.
- Never store secrets in docs, memory, chat, screenshots or Git.

## 8. Blockers and owner actions

1. Resend: both keys are in Vercel (preview branch and production). Production email stays off until `EMAIL_TRANSPORT=resend` is set as part of owner activation. On 12 Dec the domain was verified and a real test email from security@auth.nextnews.online was delivered to the technical inbox (Resend email id 01a269d5…, events sent and delivered).
2. Cloudinary: the preview key and secret are in. Production needs its own key (`vercel env add CLOUDINARY_API_KEY production`, then `CLOUDINARY_API_SECRET`) before release.
3. Owner activation (production Super Admin): see `PHASE_1_IMPLEMENTATION_REPORT.md` §8.

## 9. Next execution step

Once the keys are in, redeploy the branch preview. Then:
1. Send a real test email.
2. Upload a real photo and measure bytes, Content-Type and LCP.
3. Write Playwright specs for submit → request changes → resubmit → approve, publish-conflict 409, and Cloudinary upload/delete.
4. Then start the rich-text editor work.

## 10. Cloudinary live check (12 Dec 2026, `scripts/cloudinary-smoke.ts`, folder `tnn/preview`)

| Input | Stored master | w480 | w768 | w1200 | og (1200×630) |
|---|---|---|---|---|---|
| campus.jpg 1200×800, 204,827 B | 1200×800 (not upscaled), 195,685 B | JPEG 35,343 B | WebP 75,930 B | WebP 153,338 B | JPEG 129,702 B |
| 4032×3024 JPEG q92, 1,799,092 B | 2400×1800, 407,077 B (−77%) | JPEG 39,325 B | WebP 82,346 B | WebP 148,702 B | JPEG 119,466 B |

- A tampered upload ticket returns 401, and an unsigned URL for the private asset returns 401.
- Deleting returns `deleted`. A second delete returns `not found`, so retries are idempotent. After deletion the signed URL returns 404.
- First request for each variant (transform) takes about 0.5–0.7 s. Cached requests take 36–82 ms.
- `f_auto` served WebP or JPEG. **It did not serve AVIF on this account**, even with `Accept: image/avif`.
- Delivery headers are `private, immutable, max-age=2592000`. A browser that already loaded an image may keep showing it from its own cache after deletion. New requests get 404.

## 11. Workflow E2E (12 Dec 2026, `tests/admin/workflow.spec.ts`, desktop Chromium, branch preview `c3yoekc06`)

**5 of 5 passed.** The tests cover:
- Journalist submit, and refusal of direct publish, schedule and status tampering (403).
- The editor queue and notifications.
- Request changes: feedback is required (400 without it).
- The journalist cannot forge the review note.
- Resubmission and the revision list.
- A stale-review publish is refused (409), while publishing the fresh text succeeds.
- Article OG type.
- Breaking banner: on, off, and journalist activation refused (403).

Measured: the publish call took 363–368 ms, and the public article page was live 1.7–1.8 s after publishing.

Runner note: the Docker image has no browsers. Run Playwright from a host checkout with `@playwright/test@1.49.1` and load env files with a parser, not `source`, because passwords contain shell characters.
