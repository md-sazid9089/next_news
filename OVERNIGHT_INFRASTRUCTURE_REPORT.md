# Overnight infrastructure report

23 December 2026, 02:30 to 03:15 Dhaka time. Branch `claude/project-thread-3fyki0`, based on `main` at `44252e4`. Nothing was merged, deployed, moved or deleted, and no production data was changed.

Marks: ✅ implemented and verified · 🟡 implemented, awaiting verification · 🔍 confirmed finding · ⚠️ unconfirmed hypothesis · 🔒 awaiting owner approval

## 1. Executive summary

- ⚠️ **The 21 December spike was most probably one picture, not readers and not tests.** The link preview picture of the "Super Like" story was fetched about 10,000 times, probably by a social network's crawler. The numbers fit closely, but Cloudinary's free plan names no visitors, so the sender is not proven.
- 🔍 **Normal reading is cheap.** A homepage visit loads 3 Cloudinary photos, an article 1, and a repeat visit none. There are no duplicate downloads and no wasted sizes, so photo delivery to readers was left alone.
- ✅ **Fix:** our server now keeps preview pictures and answers crawlers itself. 200 crawler visits cost Cloudinary 200 requests before and 1 after.
- ✅ **Routine tests make no request to the real Cloudinary account**, whichever server they run against.
- 🔍 **The application runs on Hostinger in the USA and the database is in Singapore.** One database round trip takes about 213 ms.
- ✅ **Newsroom saving is faster** with the server where it is: saving a draft falls from 6.6 to 1.9 seconds and publishing from 5.7 to 1.7 seconds, in a test with the same distance to the database.
- 🔒 **Move to Singapore: YES, recommended**, at a time you choose. The full procedure is in section 10.

## 2. Cloudinary spike: cause and evidence

Source: Cloudinary's usage API per day (UTC), its list of stored pictures, the production backup of 22 December, GitHub Actions history and the code.

| December | Requests | Bandwidth | Test runs on hosted previews |
|---|---:|---:|---:|
| 12 | 71 | 5.5 MB | 11 |
| 13 to 14 | 0 | 0 | 0 |
| 15 to 19 | 155 | 10.8 MB | 9 |
| 20 | 953 | 121 MB | 18 |
| **21** | **10,637** | **1,043 MB** | **1** |

🔍 Confirmed:

- **Tests did not cause it.** 18 runs on 20 December fit inside 953 requests, so the single run on 21 December explains at most about 1%. The preview database holds no Cloudinary photo at all. GitHub's own test servers have no Cloudinary account.
- **Readers did not cause it.** The site recorded 74 page views on 21 December. At 3 photos or fewer per view, that is about 220 requests, or 2%.
- **The newsroom did not cause it.** Production has 9 Cloudinary photos in total. (The 122 "images and videos" are mostly Cloudinary's own samples and generated sizes.)
- **The design allowed it.** The preview picture `/img/<photo>/og` redirected every visitor to Cloudinary, and nothing on our side kept a copy. `robots.txt` forbids crawling, but link preview crawlers do not follow it.

⚠️ Most probable cause:

- The average answer on 21 December was **98,020 bytes**. The preview picture of the "Super Like" story is **97,191 bytes**; the difference of 829 bytes is the size of ordinary response headers. No other mix of sizes has to be assumed.
- That story was published at 14:32 Dhaka time on 21 December and shared on Facebook the same day (10 visits came from social networks). About 10,000 requests in the remaining 15.5 hours is one every 5 to 6 seconds.
- Facebook's preview crawler visited often in the first half hour on Hostinger. Other site owners report the same behaviour on [Meta's own forum](https://developers.facebook.com/community/threads/473239115254449/) (their word, not Meta data).
- What could still disprove it: a mixture of other sizes could give the same average by chance. The access log of a day on Hostinger, filtered by `/og`, would settle it.

## 3. Cloudinary fixes

| | Change | Files |
|---|---|---|
| ✅ | Preview pictures are fetched from Cloudinary once, kept on the server's disk and sent from there. Every request still checks that a published story or live campaign uses the photo. A new crop or version gets a new copy. If Cloudinary cannot answer, the old redirect is used | `src/lib/socialPreview.ts`, `src/lib/imageRedirect.ts`, `src/app/img/[id]/[variant]/route.ts` |
| ✅ | Crawlers that kept the picture get "unchanged" (304) without a download | same |
| ✅ | Test browsers cannot reach Cloudinary. The one upload test needs `E2E_CLOUDINARY=1`, or the new tick box in the manual workflow | `playwright.config.ts`, `tests/visual/*`, `tests/admin/editor-body.spec.ts`, `.github/workflows/e2e.yml` |

Checked and left alone because it already works: six fixed widths, automatic quality, no double optimisation by Next.js, lazy loading, priority for the lead photo, stable signed addresses, and 30-day browser storage of photos. JPEG instead of automatic format is deliberate: Cloudinary refuses JPEG XL for private photos on Safari.

Private originals stay private, and staff previews are unchanged.

## 4. Measurements before and after

### Photos per visit (production page, Cloudinary replaced by a stand-in)

| Visit | Photos | Size | Duplicates | Loaded without scrolling | Repeat visit |
|---|---:|---:|---:|---:|---:|
| Homepage, 1,440 px screen | 3 | 106 KB | 0 | 3 | 0 |
| Homepage, sharp laptop screen | 3 | 264 KB | 0 | 3 | 0 |
| Homepage, phone | 3 | 300 KB | 0 | 3 | 0 |
| Article, 1,440 px screen | 1 | 65 KB | 0 | 1 | 0 |
| Article, phone | 1 | 109 KB | 0 | 1 | 0 |

These did not change. The other pictures on the homepage are demo photos sent by Hostinger. The homepage HTML and styles were real; scripts were not run.

### Before and after, same machine and same steps

GitHub Actions, database slowed to 230 ms per round trip, `main` against this branch.

| | Before | After | Change |
|---|---:|---:|---:|
| Cloudinary requests for 200 crawler visits to one preview picture | 200 | 1 | −99.5% |
| Cloudinary requests by the routine tests | 0 | 0 | now enforced |
| Save a draft: database statements | 26.8 | 7.8 | −71% |
| Save a draft: waiting time | 6.6 s | 1.9 s | −71% |
| Publish or unpublish: database statements | 24 | 7 | −71% |
| Publish or unpublish: waiting time | 5.7 s | 1.7 s | −71% |
| Newsroom dashboard after a 45-second pause (one sample) | 1.22 s | 0.52 s | −58% |
| Newsroom dashboard, no pause | 0.51 s | 0.51 s | none |
| Homepage visit, requests to our server | 71 | 71 | none |
| Photo of an unpublished story | 404 | 404 | still private |

The Cloudinary saving applies to preview pictures only. How much it saves in a month depends on whether crawlers come back.

Routine tests on GitHub never had a Cloudinary account, so they were at zero before. The hosted preview tests and the visual checks were not cut off; now they are.

### Monthly estimate

| | Bandwidth a month | Credits of 25 |
|---|---:|---:|
| 21 December repeated every day, before | about 31 GB | about 31 |
| Same crawler, after | a few MB | under 0.1 |
| Readers at 75 views a day | about 0.3 to 0.7 GB | under 1 |
| Storage and transformations | | about 0.5 |

Growth estimate: 25 credits cover roughly 100,000 page views a month at the measured sizes.

Remaining risks: a crawler that downloads the ordinary photo sizes would still reach Cloudinary, and preview and production share one account and one allowance.

## 5. Hosting architecture (verified)

🔍 Reader → Hostinger CDN (Mumbai edge from Dhaka) → one Next.js server on the Hostinger Business plan → Neon through its connection pooler. Photos come straight from Cloudinary.

- Vercel serves nothing; it is paused until 21 January 2027.
- Pages are not stored by the CDN (`x-hcdn-cache-status: DYNAMIC`), so each page comes from the USA. The application itself answers from its own page cache.
- DNS is at Hostinger. `www` points to `www.nextnews.online.cdn.hstgr.net`. The domain is in a different Hostinger account from the hosting plan.
- Deployment: Hostinger builds `main` from GitHub. Rollback: redeploy the previous commit ([docs/ROLLBACK.md](docs/ROLLBACK.md)).
- Resource use, from the audit a few hours earlier: CPU 1% on average and 6% at peak, memory 439 of 3,072 MB. The server is not short of anything; distance is the problem. hPanel was signed out tonight, so this was not read again.

## 6. Regions

| Part | Region | Source |
|---|---|---|
| Application | USA, Massachusetts | hPanel, read on 22 December |
| Database | Singapore, `ap-southeast-1` | Neon host name in the configuration |
| CDN edge used from Dhaka | Mumbai | response header `mum-edge` |

## 7. Latency, measured from Dhaka

Seven requests each, one after the other, 23 December about 02:50. "Origin" is the CDN's own timing of our server.

| Address | First byte (median) | Origin part | Uses the database |
|---|---:|---:|---|
| Homepage | 526 ms | 225 ms | No |
| Bangla homepage | 522 ms | 218 ms | No |
| Article | 504 ms | 207 ms | No |
| Section | 509 ms | 217 ms | No |
| Search | 741 ms | 437 ms | One query |
| Photo address | 723 ms | 432 ms | One query |
| Health check (one query) | 733 ms | 430 ms | One query |

- One round trip between the server and Neon: about **213 ms** (430 minus 217).
- Dhaka to Neon Singapore, on the separate test database: 58 ms per query, 380 ms to connect, 1,413 ms to connect when it may have been asleep.
- Rendering a stored page takes about 9 ms on the server (earlier access log).
- A new database connection from the USA costs about seven round trips, 1.5 seconds. The earlier log shows it: newsroom checks took 1,560 to 1,625 ms after a pause and 231 to 252 ms otherwise.
- Not measured: production database cold start (the uptime monitor keeps it awake) and sign-in on production, because that needs a real account.

## 8. Singapore: recommendation

🔒 **YES.** Move the hosting plan from the USA to Singapore, after the code in this branch is live and at a quiet hour.

On 22 December the location list in hPanel offered "Asia (Singapore)" for this plan. Hostinger's [public list](https://www.hostinger.com/support/1583267-where-are-the-hostinger-servers-located/) names only India, Indonesia and Malaysia in Asia, so check the list again before starting. If Singapore is gone, take Malaysia, the nearest one to the database.

## 9. Benefits, costs and risks

| | Now | Expected in Singapore (estimate) |
|---|---:|---:|
| One database round trip | 213 ms | 1 to 5 ms |
| Page, first byte in Dhaka | about 510 ms | about 350 ms |
| Search, first byte in Dhaka | about 740 ms | about 360 ms |

**Costs.** Hostinger's article names no fee, but it does not say "free" either. The last screen before **Start** shows the details; stop if it shows a price.

**Risks** ([Hostinger's article](https://www.hostinger.com/support/5577027-how-to-transfer-your-hosting-plan-to-a-different-server-in-hostinger/), updated 4 December 2026):

- It takes up to 4 hours. hPanel is locked, and changes made meanwhile may be lost.
- Sites may stop for some hours while DNS follows.
- The location can change only once every 30 days, and going back may not be possible at all.
- The server address changes. Temporary `hostingersite.com` addresses stop working, so staging needs a new one.
- The whole plan is expected to move, which includes your other active sites. One of them (the shop) uses Cloudflare, so its server address must be changed there by hand.
- Hostinger does not say what happens to Node.js apps, variables, certificates or cron jobs. Assume they must be checked, and possibly entered again.

What does not depend on the move: articles and accounts (Neon), photos (Cloudinary), scheduled publishing (no cron job; pages expire at the scheduled moment), email records (DNS).

## 10. Migration and rollback procedure

**The day before**

1. Deploy this branch and confirm that the site is healthy.
2. In hPanel, open the production site and staging and copy every environment variable into the password manager. `.env.hostinger-production.local` on this computer does not contain the Cloudinary key and secret, nor `RESEND_API_KEY`.
3. Download a file backup of all sites on the plan from hPanel, Backups. Note any databases of the other sites, and export them.
4. Take a fresh Neon backup, and export the DNS zone from the account that holds the domain. Earlier copies are in `.backups/`.
5. Note the deployed commit, the current server address, and the DNS records of all domains.
6. Make sure you can sign in to the domain's Hostinger account and to the Cloudflare account of the shop.

**The move** (start between 01:00 and 02:00 Dhaka time; no publishing until it is finished)

1. hPanel → Websites → Manage site → Plan details → Server Details → pencil icon.
2. Choose **Asia (Singapore)**, press Next, and read the details. Stop if it shows a price or a warning not listed here.
3. Press **Start**. Do not touch hPanel until Hostinger's email with the new address arrives.
4. Check `nextnews.online` and `www`. `www` points to Hostinger's CDN name and should follow by itself. If the bare domain does not, enter the value that hPanel shows, in the domain's own account. Do not touch the `auth` records, which belong to email.
5. In Cloudflare, set the new server address for the shop. Check the other sites.
6. In hPanel, check Node version, branch `main`, variables, and certificate. Redeploy the noted commit.
7. Update the staging address in its `AUTH_ORIGIN`.

**Checks**

1. `/`, `/bn`, one article in each language, `/news`, and a search answer 200.
2. `/api/health` answers 200, and its origin time drops from about 430 ms to under 100 ms.
3. Sign in with your staff account and authenticator.
4. Save a draft, publish it, see it in both languages, then unpublish it. Schedule a story for five minutes later and watch it appear.
5. A photo and a link preview load. An advertisement shows.
6. Repeat the table in section 7.

**Rollback**

- Bad deployment: redeploy the noted commit. No DNS change is needed.
- Site fails in Singapore: **the location cannot simply be switched back**. Contact Hostinger support at once, and restore the file backup. If that fails, deploy `main` with the saved variables on another Node host and point DNS there. The database and photos are untouched, so nothing is lost.
- Vercel is not a fallback before 21 January 2027. Moving after that date gives a real second host.

## 11. Performance changes

| | Change | Effect | Files |
|---|---|---|---|
| ✅ | A newsroom save reads its records in 2 queries instead of 8, and writes them in one statement instead of several for each record. It is still one transaction, so everything is saved or nothing | See section 4 | `src/cms/store.ts`, `src/cms/newsroom.ts` |
| 🟡 | Idle database connections are kept for 4 minutes instead of 30 seconds, below Neon's 5-minute sleep | First newsroom request after a pause: 1.22 s to 0.52 s. Confirm on Hostinger that Neon still goes to sleep | `src/payload.config.ts` |
| ✅ | If the database closes an idle connection, the server logs it and opens a new one. Before, nothing handled that error | Safety | `src/cms/client.ts` |

🟡 A separate branch, `perf/production-resource-optimization`, is also finished and waiting. It answers searches and photo addresses without asking the database and lets Neon sleep. It was not changed or merged. The two branches merge without conflicts.

## 12. Tests

| Check | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Type check, lint, production build | all | 0 | 0 |
| Unit tests | 59 | 0 | 0 |
| Staff sign-in and permissions (database) | 16 | 0 | 0 |
| Browser suite, staff sign-in, part 1 | 83 | 0 | 6 |
| Browser suite, staff sign-in, part 2 | 71 | 0 | 11 |
| Browser suite, shared keys, newsroom and freshness | 41 | 0 | 3 |

Results are for the final code, commit `664151b` ([checks](https://github.com/md-sazid9089/next_news/actions/runs/51168129524), [build, browser tests and measurements](https://github.com/md-sazid9089/next_news/actions/runs/51168129564)). The measurements ran twice with nearly the same result.

The browser suites cover sign-in protection, publishing, unpublishing, scheduling, cache freshness, English and Bangla, advertisements and page layout. Skipped tests need a condition that run does not have, such as a desktop screen or a real Cloudinary account. No component, style or text was changed. A pixel comparison was not run.

Not tested: this branch on Hostinger, and the real upload to Cloudinary, which was not changed.

## 13. Files and commits

| Commit | Content |
|---|---|
| `c090735` | Preview pictures from our server, batched newsroom writes, longer-lived connections |
| `6761da2` | Tests cut off from Cloudinary, new measurements |
| `664151b` | Safety for a change that names one record twice |

The commits are also pushed to GitHub, because the builds and browser tests run there. No pull request was opened.

All changed files are in the tables of sections 3 and 11. New test tools: `tests/perf/infrastructure.mjs`, `tests/ci/cloudinary-stand-in.mjs` and `tests/unit/socialPreview.test.ts`, run by `.github/workflows/node-server.yml`. There is no database migration and no new variable. No secret is in the changes.

## 14. Blockers

- hPanel was signed out in the built-in browser. The access log could therefore not be searched for the crawler, and current CPU and memory were not read.
- Cloudinary publishes the figures of 22 December only after 06:00 Dhaka time.
- The price of the server move is not published.

## 15. Decisions for you

1. 🔒 Merge and deploy this branch.
2. 🔒 Merge and deploy `perf/production-resource-optimization`.
3. 🔒 Move to Singapore, and when: soon, or after 21 January when Vercel is available again as a second host.

## 16. Steps to production

1. Open a pull request from `claude/project-thread-3fyki0` to `main` and wait for the required check.
2. Deploy to staging first. Check that a link preview address answers 200 there and that a draft can be saved.
3. Merge. Hostinger deploys `main`.
4. Check: `curl -I https://www.nextnews.online/img/cl-f27c2f38-63c3-44d7-bb01-6cd1b68c1c0f/og` answers 200 with `image/jpeg`, not 302. Publish and unpublish one test story.
5. The next day, look at Cloudinary's daily requests, and in Neon check that the database still sleeps.
6. Do the same with the second branch, separately, so that any problem can be traced to one change.
7. Then plan the move to Singapore with section 10.

To undo a deployment, redeploy `44252e4`.
