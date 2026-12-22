# Moving The Next News from Vercel to Hostinger

Status, open items and the verdict are in the last section. Companion documents: [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md), [ROLLBACK.md](ROLLBACK.md), [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md), [TEST_RESULTS.md](TEST_RESULTS.md). No secret values and no private admin path belong in these files: the repository is public.

## 1. Why the admin page answered 404

`TNN_ADMIN_PATH` was not among the variables set on Hostinger. The admin panel lives under an internal route that is never served directly. `src/proxy.ts` maps the private address in `TNN_ADMIN_PATH` to it, and `resolveAdminBasePath()` in `src/admin/paths.ts` returns nothing in production when that variable is missing or unsafe. The proxy then treats the address as an ordinary public page, which does not exist.

This is deliberate and has been kept. The fix is configuration, plus a check that makes the omission visible:

| Evidence | Result |
|---|---|
| Response headers of the private address on staging | 404 with `x-middleware-rewrite: /en/<private path>`: the proxy ran and had no admin path |
| Variables listed in hPanel | `DATABASE_URL` and six others, without `TNN_ADMIN_PATH` |
| `git log main..feature/backend-integration` | Empty: no admin code was missing from the deployed `main` branch |
| Automated test on Node 22 | Same build: without the variable 404, with it 200 |

`pnpm build` now runs `scripts/preflight.ts` first. When `TNN_DEPLOY_ENV` is `production` or `preview`, a missing or unsafe admin path stops the build, and Hostinger keeps the previous deployment online.

## 2. How staff sign in

The address is the site's domain followed by the value of `TNN_ADMIN_PATH`. There is no link to it anywhere on the site.

- **Staff accounts** (`STAFF_AUTH_MODE=staff`, as production uses): Staff Access Key, then email and password, then the authenticator code.
- **Shared keys** (`STAFF_AUTH_MODE` unset or `legacy`, as staging uses): the admin access key, then the Super Admin key.

Both need no email. Email is used for password resets, invitations, security notices and contact-form notifications.

Never use the emergency owner-recovery command to solve a sign-in problem on a new host: it clears the owner's authenticator. Check the variables first.

## 3. Hostinger settings

| Setting | Value |
|---|---|
| Framework | Next.js |
| Node version | 22.x (24.x also satisfies `package.json`) |
| Root directory | `./` |
| Package manager | pnpm (version pinned in `package.json`) |
| Build command | `pnpm run build` |
| Output directory | `.next` |

The panel has no field for the install or start command: it runs `pnpm install` and starts the Next.js server itself. It passes variables to the build through a `.env` file, which the preflight check reads as well.

Hostinger runs one long-lived process per hostname. The Business plan allows 120 processes and threads and 60 entry processes, shared by every site on the plan, and ends a request after 120 seconds ([limits](https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/)). `UV_THREADPOOL_SIZE=2` keeps the thread count down ([guidance](https://www.hostinger.com/support/how-to-fix-503-and-too-many-processes-errors-on-node-js-websites-at-hostinger/)).

What replaces each Vercel feature:

| On Vercel | On Hostinger |
|---|---|
| `VERCEL_ENV` tells preview from production | `TNN_DEPLOY_ENV`. When neither is set, a production server is treated as production, so forgetting it never relaxes a rule |
| `pnpm vercel-build` migrates, then builds | Migrations are applied on purpose (section 6). The build only checks them, read-only |
| Vercel sets the visitor's address | `X-Real-IP`, or the last `X-Forwarded-For` entry ([Hostinger CDN headers](https://www.hostinger.com/support/hostinger-cdn-visitor-ip-addresses-in-logs-and-analytics/)). Earlier entries can be forged and are ignored |
| Vercel's CDN keeps public pages | The app's own page cache does. Hostinger's CDN reported `DYNAMIC` for pages |
| Vercel redirects the bare domain to www | A permanent redirect in `next.config.ts`, active when `NEXT_PUBLIC_SITE_URL` is a www address |

## 4. Variables

Templates: [.env.hostinger.preview.example](../.env.hostinger.preview.example) and [.env.hostinger.production.example](../.env.hostinger.production.example). Preview and production values are not interchangeable.

"Build" means the value is read while building; every variable is also read at run time. hPanel keeps no history of variables ([Hostinger](https://www.hostinger.com/support/how-to-edit-or-add-environment-variables-after-deployment/)), so keep the values in a password manager. Always finish a change with a full redeploy: public pages are partly rendered during the build, and the build runs the checks.

| Name | Required | Used in | Preview source | Production source | Purpose | Redeploy | Sensitive |
|---|---|---|---|---|---|---|---|
| `TNN_DEPLOY_ENV` | Yes | Build, run | `preview` | `production` | Declares the environment, turns the build checks on | Yes | No |
| `NEXT_PUBLIC_SITE_URL` | Yes | Build, run | Temporary address | `https://www.nextnews.online` | Canonical links, sitemap, bare-domain redirect | Yes | No |
| `DATABASE_URL` | Yes | Build, run | Neon project `next-news-preview` | Existing production Neon project | Content and accounts | Yes | Yes |
| `PAYLOAD_SECRET` | Yes | Build, run | Existing preview value | Existing production value | Content layer key; also derives the statistics key | Yes | Yes |
| `TNN_ADMIN_PATH` | Yes | Build check, run | Private staging path | Existing production path | Address of the newsroom | Yes | Private |
| `STAFF_AUTH_MODE` | Production | Build check, run | Unset, or `staff` | `staff` | Sign-in method | Yes | No |
| `STAFF_KEY_PEPPER` | With `staff` | Build check, run | Value the preview keys were made with | Existing production value | Verifies Staff Access Keys | Yes | Yes |
| `MFA_ENCRYPTION_KEY` | With `staff` | Build check, run | Value the preview authenticators were made with | Existing production value | Decrypts authenticator secrets | Yes | Yes |
| `AUTH_ORIGIN` | With `staff` | Build check, run | Temporary address | `https://www.nextnews.online` | Links in emails | Yes | No |
| `TNN_ADMIN_ACCESS_KEY_SHA256` | Shared keys only | Build check, run | Existing preview value | Not needed in `staff` mode | First shared key | Yes | Yes |
| `TNN_SUPER_ADMIN_KEY_SHA256` | Shared keys only | Build check, run | Existing preview value | Not needed in `staff` mode | Second shared key | Yes | Yes |
| `TNN_ADMIN_SESSION_SECRET` | Shared keys only | Build check, run | Existing preview value | Not needed in `staff` mode | Signs shared-key sessions | Yes | Yes |
| `EMAIL_TRANSPORT` | Optional | Run | `disabled` | `resend` | Turns email on | Yes | No |
| `RESEND_API_KEY` | With `resend` | Run | Leave out | Existing production value | Sends email | Yes | Yes |
| `AUTH_EMAIL_FROM`, `AUTH_EMAIL_INVITE_FROM` | Optional | Run | Leave out | Senders on `auth.nextnews.online` | Sender names; the defaults are the same | Yes | No |
| `AUTH_EMAIL_REPLY_TO` | Optional | Run | Leave out | Owner's choice | Reply address | Yes | No |
| `OWNER_EMAIL` | Optional | Run | Leave out | `technicalteam.nextnews@gmail.com` | The owner's inbox, not a sender | Yes | Private |
| `CLOUDINARY_CLOUD_NAME` | Yes | Run | Existing value | Existing value | Photo delivery | Yes | No |
| `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Yes | Run | Preview key pair | Production key pair | Signed uploads and delivery | Yes | Yes |
| `CLOUDINARY_FOLDER` | Optional | Run | Default `tnn/preview` | Default `tnn/production` | Upload folder | Yes | No |
| `TNN_ALLOW_INDEXING` | Optional | Build, run | No effect | Unset until the owner decides | Lets search engines index the site | Yes | No |
| `ANALYTICS_SECRET`, `ANALYTICS_RETENTION_DAYS`, `TNN_ANALYTICS` | Optional | Run | Leave out | As on Vercel, if set there | Visit statistics | Yes | First one |
| `UV_THREADPOOL_SIZE` | Recommended | Run | `2` | `2` | Fewer threads on the shared plan | Yes | No |

`ANALYTICS_SECRET`: if production relied on `PAYLOAD_SECRET` for statistics, keep it unset, or returning visitors are counted as new.

## 5. Email

Payload printed "No email adapter provided" at start. It was harmless: nothing in this project sends mail through Payload, and every message goes through `src/staff/email.ts` to Resend. `src/payload.config.ts` now says so with an adapter that refuses to send, which removes the warning. No email was sent and no service was bought for this.

## 6. Database

Checked on 22 December 2026 with sessions forced to read-only:

| Database | Migrations | Content |
|---|---|---|
| `next-news-preview` (staging) | 5 of 5 | 105 articles, test accounts |
| Production | 5 of 5 | 105 articles, 9 campaigns, 47 media items, 2 active Super Admins, 1 active and 1 invited Editor |
| Old preview branch inside the production project | 2 of 5 | Do not use |

The schema the code needs is identical in staging and production, so the move needs no migration and no data copy: Hostinger connects to the same Neon project that Vercel uses.

Isolation was confirmed from the configuration itself, read-only:

| Check | Result |
|---|---|
| Host in Hostinger's `DATABASE_URL` and `DATABASE_URL_UNPOOLED` | The `next-news-preview` endpoint |
| `neon.project_id`, `neon.branch_id`, `neon.endpoint_id`, `neon.timeline_id` and the Postgres system identifier, reported by both databases | All five differ between staging and production |
| Hostinger's `PAYLOAD_SECRET`, session secret and shared-key digests | Match the preview set, none matches production |

When a future release adds a migration, apply it before deploying, from a computer, with the target database's direct connection string in the environment:

```
pnpm db:migrate
```

The build then passes the check. All migrations are additive, so the previous version keeps working against the newer schema.

The owner has moved Neon to the paid Launch plan, so the free-plan transfer limit of December 2026 no longer applies. Keep using the existing production database; do not create a replacement.

## 7. Server location

The Hostinger plan runs in the USA (Massachusetts); the Neon databases are in Singapore (`ap-southeast-1`), and most readers are in Bangladesh. Every database query crosses half the world, and pages that Hostinger's CDN does not keep come from the USA. Times measured on staging are in [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md). A Hostinger location in Asia would shorten both. The location belongs to the whole plan, including three unrelated sites, so changing it is the owner's decision. It is not required for the move.

## 8. How changes reach readers

| Change | What happens |
|---|---|
| Publish, edit, unpublish, delete, move to another section, new address, breaking news, homepage, campaign, site settings | Every cached public page and both sitemaps expire at once; each page is rendered again when next opened |
| Scheduled story, end of a breaking banner, start or end of a campaign | Pages rendered earlier are cached only until that moment |
| Draft saves, reviews, tags, media details | Nothing expires: readers cannot see them |

English and Bangla follow the same rules, and none of this needs a redeploy. Pages also refresh every 5 minutes as a safety net. Newsroom pages, drafts and account pages are always sent with `no-store`.

If the bare domain and the www domain are set up as two sites, each has its own process and page cache. Attach both to one site, so the bare domain only redirects.

## 9. Status on 22 December 2026

**Verdict: GO for the domain move, once the owner has settled the server location and approved the DNS change.** The branch is merged into `main` (`44252e4`) and a separate production site runs it on Hostinger with the existing production database. The domain still points at Vercel, which answers every address with 402 `DEPLOYMENT_DISABLED`, so the public site is offline until the domain moves.

Checked on the production site's temporary address without changing any content:

- Strict preflight passed in the build. No server errors in the access log.
- All 345 sitemap pages answer 200 with the right canonical address and `noindex`. All 32 images used on the homepage and the 172 article pages linked from it load. Search, old-link redirects and hidden admin addresses behave as before.
- The owner signed in with key, password and authenticator. All 16 console screens open. Cloudinary answered a live usage request with the production keys, and the Media page showed no broken image.
- Schedules need no background job: a scheduled story counts as published once its time has passed.
- The backup was restored in full ([ROLLBACK.md](ROLLBACK.md)).

Still open:

1. Server location (section 7). A transfer changes the address, so decide before DNS.
2. Email is off until `RESEND_API_KEY` is added and `EMAIL_TRANSPORT=resend` is set. Password resets, invitations and security notices do not work before that.
3. Uploading a photo and publishing were tested on staging only, not in production.
4. The Neon history length has not been confirmed in the Neon console.
5. The first production deployment has no earlier one to roll back to.

Staging changes made in hPanel: added `TNN_ADMIN_PATH`, `TNN_DEPLOY_ENV` and `UV_THREADPOOL_SIZE`; the owner added the three Cloudinary variables; the branch changed from `main` to the migration branch. Auto-deployment is on, so every push to that branch redeploys staging. It can go back to `main` once this branch is no longer used.

Known and accepted:

- The server is in the USA and the database in Singapore (section 7).
- `NEXT_PUBLIC_SITE_URL` on staging is still the production address, so its canonical links point there. Staging is `noindex`.
- A page being rendered at the exact moment of a publish can keep the previous version until the next refresh, at most 5 minutes.
- Staging's preview database still holds older test stories, visible on its homepage.
