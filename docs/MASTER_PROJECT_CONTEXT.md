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
| Hosting move | A move to Hostinger is prepared on branch `claude/project-thread-6me5oa` and runs on staging; the domain still points at Vercel, which is disabled (402), so the public site is offline. Status, conditions and steps: [HOSTINGER_MIGRATION.md](HOSTINGER_MIGRATION.md). |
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
- **Authors.** Built-in authors live in `src/data/authors.ts`; a Super Admin adds more from the Author field of the Article Editor (`createAuthor`, permission `author.create`). Added ones are `author:<id>` rows in `records` (no migration), are a credit only (never an account), and have an optional second spelling (`setAuthorOtherName`): the Bangla site shows the Bangla one and the English site the English one.
- **Media deletion.** Refused while any article uses the image. The Cloudinary copy is destroyed with `invalidate=true` inside the write transaction, so a failed delete can be retried.

## 4. Important files

`src/cms/newsroom.ts` (server rules) · `src/admin/data/logic.ts` (status logic) · `src/staff/rbac.ts` (permissions) · `src/admin/screens/{EditorScreen,QueueScreen}.tsx` · `src/admin/components/editor/PublishTools.tsx` (share panel, revisions) · `src/lib/cloudinary.ts` · `src/lib/imageRedirect.ts` · `src/app/img/[id]/[variant]/route.ts` · `src/cms/cloudMedia.ts` · `src/components/common/SmartImage.tsx` · `src/lib/seo.ts`

## 5. Status

| Phase | Implemented | Tested | Deployed |
|---|---|---|---|
| 1 Auth & security | Yes (earlier sessions) | Unit 28/28. Earlier staff E2E: 22 passed, 2 skipped. | Preview yes. Production code is present but in `legacy` mode. |
| 2 Editorial workflow | Review workflow, Publish Both, revisions, notifications, queue polling, Facebook share panel, article OG/hreflang | Typecheck and lint clean, unit tests. **No new E2E yet.** | Branch preview |
| 3 Cloudinary | Signed upload, verification, private drafts, responsive delivery, safe delete | Unit tests (including Cloudinary's documented signature vector). Live upload, verification, variants and deletion checked against the real account (§10). Browser upload through the console E2E-tested (§13). | Branch preview (falls back to Postgres uploads) |

**Not done yet (honest list):**
- Side-by-side EN/BN: exists as the Languages screen (`LanguagesScreen.tsx`); the main editor still uses language tabs.
- Media Library: crop/focal point, EN/BN captions, usage references.
- Migration of old Postgres uploads to Cloudinary.
- Cloudinary usage panel (`usage()` exists but is not shown in the UI).
- Performance measurements.

## 6. Environment variable names (values only in Vercel / git-ignored `.env*.local`)

`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `PAYLOAD_SECRET`, `TNN_ADMIN_PATH`, `TNN_ADMIN_SESSION_SECRET`, `TNN_ADMIN_ACCESS_KEY_SHA256`, `TNN_SUPER_ADMIN_KEY_SHA256`, `NEXT_PUBLIC_SITE_URL`, `STAFF_AUTH_MODE`, `STAFF_KEY_PEPPER`, `MFA_ENCRYPTION_KEY`, `AUTH_ORIGIN`, `OWNER_EMAIL`, `EMAIL_TRANSPORT`, `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `AUTH_EMAIL_INVITE_FROM`, `AUTH_EMAIL_REPLY_TO`, `EMAIL_ALLOWED_RECIPIENTS`, `E2E_MAILBOX_SECRET`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER`.

Preview variables are scoped to the git branch. `claude/project-thread-zgieze` has a copy of the `feature/phase-1-auth-security` preview set, plus `AUTH_EMAIL_REPLY_TO` and `CLOUDINARY_CLOUD_NAME`.

## 7. Guardrails

- GitHub `main` is protected: the `playwright` check is required and force-push and deletion are blocked. Admins can still bypass it. Auto-merge is disabled. PRs #5 and #6 were merged by the owner's own account, not by automation.
- Production auth cutover needs a deliberate env change (`STAFF_AUTH_MODE`) plus a redeploy. Merging code alone does not cut over.
- Never store secrets in docs, memory, chat, screenshots or Git.

## 8. Blockers and owner actions

1. Resend: both keys are in Vercel (preview branch and production). Production email stays off until `EMAIL_TRANSPORT=resend` is set as part of owner activation. On 12 Dec the domain was verified and a real test email from security@auth.nextnews.online was delivered to the technical inbox (Resend email id 01a269d5…, events sent and delivered).
2. Cloudinary: preview and production each have their own key and secret, and `CLOUDINARY_CLOUD_NAME` is set for both (names checked 12 Dec).
3. Owner activation (production Super Admin): see `PHASE_1_IMPLEMENTATION_REPORT.md` §8.

## 9. Next execution step

1. Owner activation (see §8.3), then the release PR to `main` once the owner approves.
2. Media Library extras: crop/focal point, EN/BN captions, usage panel; migrate old Postgres uploads.
3. Performance measurements (LCP, CLS, transfer) before and after on the preview.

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

## 12. Recovery drill (12 Dec 2026, `tests/admin/recovery-drill.spec.ts`, preview database, test Super Admin only)

**Passed.** The opt-in spec (`RECOVERY_DRILL=1`) runs the real `pnpm staff:admin recover-owner` in the Docker app container against the preview database, then checks the runbook's promises:
- A non-Super-Admin address is refused.
- The existing session is signed out.
- The emailed (test mailbox) link works once and does not reveal the newsroom address.
- The old password stops working; the new one leads to a fresh Google Authenticator enrollment with ten new recovery codes.
- An `owner.recovery` audit event is recorded.

The command took about 16 s, including container start. Afterwards `seed-e2e` restored the shared test accounts.

**Bug found and fixed:** `payload run` drops `--name value` flags before the script sees them, so the documented `recover-owner --email … --reason …` (and `bootstrap-owner --link-file …`) could not work. Options are now written `name=value`, for example `pnpm staff:admin recover-owner email=… reason="lost phone" link-file=./owner-reset.txt`. The runbooks were updated.

## 13. Rich-text body (12 Dec 2026)

- Toolbar: image from the Media Library (with caption and credit), table (columns × rows, add row), YouTube or Facebook embed, find and replace (text only, never tags), full screen (Esc to leave), and a mobile "More" menu. Paste is always plain text.
- One allow-list sanitiser (`src/cms/sanitize.ts`) runs in the browser and again on the server. It keeps Media Library images (`/img/<id>/w…` or `/media/…`), figures, simple tables and approved embeds stored as `data-embed` attributes. Raw iframes, scripts, outside image URLs and all other attributes are dropped.
- Readers (`src/lib/bodyHtml.ts`): embeds become lazy iframes (youtube-nocookie.com, Facebook plugin page); body images get a responsive `srcset` (480/768/1200), lazy loading and async decoding; tables scroll sideways on phones. Draft images in the editor load through the staff image route.

**E2E (`tests/admin/editor-body.spec.ts`, branch preview `p53h6vl4p`, desktop Chromium): 4 of 4 passed.**
- Toolbar: table, YouTube embed, refusal of other embed addresses, find and replace, full screen and Esc.
- Phone (390 px): essentials shown, the rest behind More, no sideways scroll.
- A real photo uploaded through the Media Library goes straight to Cloudinary (the browser posts to api.cloudinary.com; it appeared in the library about 5.3 s later). Staff see it (302), readers get 404 until a published story uses it.
- After publishing: table, youtube-nocookie and Facebook plugin iframes, body image with `srcset` and lazy loading served to readers (302). A raw iframe, script and outside image were stripped and no script ran. Deleting the image removed it (private address 404).

## 14. Remaining Phase 1–3 items (12 Dec 2026)

- Editor: English and Bangla side by side on desktop (≥1100 px, toggle remembered per device); tabs on phones. SEO cards per language.
- Media Library: focal point (tap) and crop (drag, Cloudinary images only) via `FramingTool`; Cloudinary applies the crop to every size and fills the 1200×630 social image around the focal point. Featured images and media items have Bangla alt text and caption; the Bangla page uses them.
- Cloudinary usage panel in the Media Library (editors and above), from Cloudinary's usage API.
- Deleted images: the public `/img` redirect is `max-age=0, must-revalidate` for browsers and 60 s at Vercel's CDN, so a deletion reaches every reader within about a minute.
- E2E `tests/admin/editor-body.spec.ts` on preview `3203nvh4o`: 7/7 (side-by-side and phone tabs, real Cloudinary upload, crop + focal social image served 200 JPEG, Bangla alt/caption on /bn, object-position 30% 40%, usage panel, redirect `max-age=0`).
- `pnpm media:migrate` (dry run by default; `apply=yes`, optional `delete-old=yes`) moves Postgres uploads to Cloudinary and rewrites article references. Tested locally end to end. The preview has no Postgres uploads (its 38 images are bundled site files). Production count not yet checked.
- Preview E2E test password rotated and test accounts re-seeded; CI secrets `PREVIEW_ADMIN_PATH` and `PREVIEW_E2E_*` set in GitHub. The unused Resend keys were already deleted (only the preview v3 and production keys remain).

## 15. Activation readiness (12 Dec 2026, read-only checks)

- Production database: both migrations applied (`initial`, `staff_auth`); 0 staff accounts; 0 active Staff Access Keys; 0 Postgres uploads (no media migration needed).
- Production env lacks `STAFF_KEY_PEPPER`, `MFA_ENCRYPTION_KEY`, `AUTH_ORIGIN` and `STAFF_AUTH_MODE`. Freshly generated production values are in the git-ignored `.env.production-activation.local` on the owner's computer (never committed). `AUTH_ORIGIN` is `https://www.nextnews.online` (the apex redirects there).
- Activation does not need the release merge: `main` already has the Phase 1 code and schema. The release PR comes after the owner confirms enrollment.
- Preview performance (Playwright, 2 runs each): desktop `/` LCP 1.08–1.30 s, CLS 0; `/bn` LCP 1.47–1.51 s, CLS 0.019. Mobile (Pixel 7 emulation) `/` LCP 0.90–1.05 s, CLS 0; `/bn` LCP 1.35–1.78 s, CLS 0.
- 12 Dec 2026, owner-approved: production now runs `STAFF_AUTH_MODE=transition` (redeploy of the same `main` code, `4sytzto90`; rollback target `oaot0u3jn`, or set `legacy` and redeploy). Staff key gate is the default, the shared-key login still works at the private path with `?legacy=1`. One production Staff Access Key was created and the owner invitation is pending (single use, 24 h). Email stays disabled in production. Next: owner enrolls, confirms, then the release PR and the switch to `staff`.

## 16. Neon transfer incident (12 Dec 2026)

- The free `next_news` Neon project (production + old preview branch) reached 5.08 / 5 GB public transfer for December (resets 1 Jan). Old preview branch 4.48 GB, production 0.60 GB. Not suspended at the time.
- Cause: every newsroom request and every public render read the whole `records` article set (~0.6 MB with 102 stories, more with accumulated QA stories), the Review Queue repeated it every 3 s, and full E2E runs multiplied it.
- Fix 1: the preview of `claude/project-thread-zgieze` now uses its own free Neon project `next-news-preview` (separate 5 GB allowance; demo seed + preview test accounts; no production data or secrets). Other old feature-branch previews still point at the old preview branch.
- Fix 2: `findRows` reuses unchanged rows in memory after a two-row freshness check (row count + newest `updatedAt`), so an unchanged read costs well under 1 KB instead of ~0.6 MB; writes always read fresh inside their transaction. Review Queue polls every 10–60 s and pauses in hidden tabs.
- Full E2E runs only against the isolated preview; never against production.

## 17. Production release (12 Dec 2026)

- PR 7 merged to `main` as `75a1118` after all checks passed on the isolated preview (Playwright 141 passed, 8 expected skips; unit 33/33).
- Production deployment `6tcampweo` (https://www.nextnews.online): `STAFF_AUTH_MODE=staff`, `EMAIL_TRANSPORT=resend`. Shared-key login returns 404 and legacy sessions are no longer honoured. Owner (Super Admin, MFA) active with a live session.
- Rollback: promote `lcd1aav56` (same code, transition mode) or `4sytzto90` (pre-release code, transition mode); or set `STAFF_AUTH_MODE=transition` and redeploy.
- Smoke (light, no DB-heavy runs): `/`, `/bn`, `/news`, `/bn/news`, an article in both languages 200 with noindex and og:title/og:image; staff key gate shown with and without `?legacy=1`.
- Open: production email delivery not yet observed end to end (the owner can test with "Forgot password"); `/robots.txt` returns 404 (pages carry noindex); production Neon transfer stays over the free allowance until 1 Jan.

## 18. Branding: custom wordmark (12 Dec 2026)
- The owner's blackletter wordmark replaces the old SVG nameplate path (`nameplatePath.ts` removed). Assets: `public/branding/tnn-logo-dark.png` (black ink, for light backgrounds) and `tnn-logo-light.png` (white ink, for dark backgrounds), both trimmed, transparent, 1200px wide; paths in `brand.logo.wordmarkDark` / `wordmarkLight`.
- `src/components/layout/Wordmark.tsx` renders it in the desktop masthead (220x64 box, tagline below), the mobile bar (30px tall, 26px under 381px; replaces the old N monogram + "TNN") and the footer. All current surfaces are light, so the dark variant is used everywhere; `tone="light"` is ready for a dark surface.
- Footer (Design D, 12 Dec 2026): charcoal #151515, four columns (Explore, The Publication, Social, Utilities with Back to top and EN/BN switch), oversized white wordmark (`tnn-logo-light.png` / `-2400.png` srcset, 90% width, max 1200px) with the tagline, then copyright, compact demo notice, Privacy and Comment Policy. Labels in `messages/*.json` (`footer*`). Editorial Policy and Terms of Use are not linked because no page exists yet; social links still use the placeholder `brand.social` URLs until official accounts are supplied. Apps and Conference Hall removed from the footer (still in the mobile menu list `footerLinks.ts`).
- Favicon, app icons, OG image and JSON-LD logo are unchanged: no compact mark was supplied, and the horizontal wordmark is not forced into an icon. The newsroom sign-in panel (40px, 32px on mobile) and console sidebar (30px) use the light variant on their navy backgrounds.
