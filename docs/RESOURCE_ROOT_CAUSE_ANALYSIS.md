# Resource root cause analysis

Evidence collected 22 to 23 December 2026 from the Vercel usage page, hPanel, the Neon console and read-only SQL, the Cloudinary usage API, the first access log after go-live, GitHub Actions history and the source code. Nothing in production was changed. Companion documents: [PRODUCTION_PERFORMANCE_REPORT.md](PRODUCTION_PERFORMANCE_REPORT.md), [INFRASTRUCTURE_COST_ANALYSIS.md](INFRASTRUCTURE_COST_ANALYSIS.md), [CAPACITY_PLANNING.md](CAPACITY_PLANNING.md), [MONITORING_AND_PREVENTION.md](MONITORING_AND_PREVENTION.md).

## Short answer

The Vercel limit was not used up by readers. The code multiplied every visit, and most visits were our own automated browser tests.

1. **The multiplier (application).** Until 22 December every cached page expired after 60 seconds, every newsroom save (drafts included) expired every page, and one homepage view caused 279 extra page prefetches. One visit could therefore render dozens of pages.
2. **The trigger (testing).** The end-to-end suite ran 41 times against Vercel previews between 11 and 21 December, for about 477 minutes. Preview deployments count towards the same limit as production.
3. **The rest.** Even on days with no commits and no tests the project used 3 to 8 minutes of CPU a day. At about 6 minutes a day, that alone is roughly 3 of the 4 hours the Hobby plan allows in 30 days.

The multiplier was fixed before the move to Hostinger. On Hostinger the site uses very little. The cost that remains is Neon: refreshing unchanged pages kept the database awake around the clock. The branch `perf/production-resource-optimization` fixes that.

## Vercel, day by day

Active CPU of project `zippy-carbon-v09j4mq`, read from the height of the bars in the usage chart (about ±1 minute). They add up to 4 h 26 m, against 4 h 28 m stated by Vercel. Test minutes are wall time in GitHub Actions; days are UTC.

| December | Active CPU | E2E runs | E2E minutes | Commits | Notes |
|---|---:|---:|---:|---:|---|
| 11 | 24 min | 2 | 11 | 15 | Backend goes live, 21 newsroom actions |
| **12** | **56 min** | 11 | 154 | 46 | Release day |
| 13 | 6 min | 0 | 0 | 0 | |
| 14 | 3 min | 0 | 0 | 0 | |
| 15 | 29 min | 7 | 85 | 10 | Tests ran late in the evening |
| 16 | 23 min | 0 | 0 | 0 | 22 newsroom actions, each expiring every page |
| 17 | 8 min | 0 | 0 | 0 | |
| 18 | 8 min | 0 | 0 | 0 | |
| 19 | 12 min | 2 | 16 | 2 | |
| **20** | **71 min** | 18 | 196 | 40 | Eight pull requests merged, about 20 deployments |
| 21 | 27 min | 1 | 15 | 2 | Newsroom active; 74 page views by real readers |

The two busiest days are the two heaviest test days, at the same rate: 0.36 minutes of CPU per test minute on both. At that rate the tests explain about 170 of the 268 minutes, or roughly 60 to 65%. Quiet-day traffic explains about a quarter. Newsroom work, builds and manual checks explain the rest. These shares are estimates: Vercel does not split CPU by visitor, and the Hobby plan no longer holds the request logs of those days.

Other totals for the same 30 days (whole team): provisioned memory 206.7 of 360 GB-hours, ISR writes 203,000, ISR reads 152,000, function calls 320,000, CDN requests 535,000, transfer 19.5 of 100 GB, image transformations 722 of 5,000. Only Active CPU stopped the project: 4 h 35 m of 4 h. Vercel states that the pause lasts until **21 January 2027**, so Vercel is not available as a fallback host before then.

**Why ISR writes were so high.** Vercel counts writes in units of 8 KB. A homepage is about 350 KB of HTML (410 KB in Bangla) plus its data copy, so one refresh costs about 50 to 100 units. With 60-second lifetimes and all pages expiring on every save, a few thousand refreshes are enough for 200,000 units.

## Who uses what

| Possible consumer | Finding | Confidence |
|---|---|---|
| Real readers | Small. 74 page views by 25 visitors on 21 December, 7 by 7 on 22 December | Confirmed (first-party analytics) |
| Search crawlers | Very small. Googlebot 1 request in the first half hour; Facebook's link checker more | Confirmed for that window |
| Other bots and scanners | The largest group after our own checks: 383 of 1,512 requests in 29 minutes | Confirmed for that window |
| The owner's uptime monitor | One homepage request every 30 seconds, 2,880 a day. Cheap for the web server, expensive for the database before this branch | Rate confirmed in the log; the owner confirms running a monitor at this rate |
| Automated browser tests | The largest single consumer on Vercel | Probable (strong correlation) |
| Background jobs | None in the application. 30 cron calls in 30 days across the Vercel team | Confirmed |
| Scheduled publishing | No timer: a page is cached until the scheduled moment | Confirmed in code |
| Cache refreshing | The main multiplier on Vercel; the main reason Neon stays awake now | Confirmed |
| Internal calls | Newsroom session check every 60 s per open tab, hidden tabs included | Confirmed in code; fixed in the branch |
| Database | Tiny data (10 MB), no missing index, no N+1 on public pages. Cost comes from hours awake, not from work done | Confirmed |
| Image processing | Small since WebP only and 30-day storage | Confirmed |
| Builds | Separate allowance on Vercel (14 h 20 m of build CPU), not the one that ran out | Confirmed |
| Staging | 2,369 requests on 22 December, nearly all our testing. Its database is a separate Neon project | Confirmed |
| Other sites on the Hostinger plan | Next to nothing: about 0% CPU and at most 15 MB of memory over 30 days | Confirmed |
| OrderFit, in the same Neon organisation | 32% of the current Neon bill | Confirmed |

## Ranked findings

Line numbers refer to `main` at `44252e4` unless stated otherwise.

### Confirmed

| # | Issue | Evidence | File | Resource | Severity | Impact | Fix | Risk | How to verify |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Refreshing an unchanged page asks the database whether anything changed, at least every 5 minutes as long as anything opens a page | Neon operations log: awake 24.0 of 24 hours on 21 December, with 74 real page views; awake without a pause since 22:37 on 22 December | `src/cms/store.ts:75-90`, `src/app/[locale]/*` `revalidate = 300` | Neon compute | High | Up to 182 CU-hours, about $19 a month at the smallest size | Writes announce themselves through a shared file; ask the database only then, or once an hour. **Done in branch** | Low | CI measurement; suspend events in Neon after deployment |
| 2 | Page lifetime of 60 s, with every save expiring all pages | Code at `b85e9ec`; CPU −68% for draft saves in the earlier measurement | `src/app/[locale]/layout.tsx:62`, `src/app/tnn-console-internal/api/content/route.ts:30` (`b85e9ec`) | Vercel CPU, ISR writes | Critical then | Main multiplier of the incident | **Live since 22 December** | Low | `tests/admin/freshness.spec.ts` |
| 3 | 279 prefetches per homepage view | 352 requests per view, now 71 | `src/components/i18n/LocaleLink.tsx` | Vercel CPU, calls | Critical then | −83% CPU per homepage visit | **Live** | Low | Same test file |
| 4 | Every image address costs a database query. The one-minute CDN copy depended on a Vercel-only header | Production p50 235 ms, p99 960 ms for `/img/…`, against 9 ms for pages | `src/app/img/[id]/[variant]/route.ts`, `src/lib/imageRedirect.ts:30` | Neon, speed | High | One USA to Singapore round trip per photo | Answered from memory. **Done in branch** | Low | CI measurement; access log after deployment |
| 5 | Search asks the database each time | p50 241 ms in production | `src/lib/content.ts:144` | Neon, speed | Medium | Same round trip | **Done in branch** | Low | CI measurement |
| 6 | Newsroom tabs in the background ask for their session every minute | Code; production log | `src/admin/components/shell/AdminShell.tsx:208` | Neon compute | Medium | One forgotten tab keeps the database awake for up to 48 hours | Ask only while visible, and at once when shown again. **Done in branch** | Low | Network panel on a hidden tab |
| 7 | Neon organisation is over its $2 alert after 8 days ($4.62) | Neon billing page | Setting | Cost control | Medium | The alert no longer warns of anything new | Owner sets a meaningful limit | None | Billing page |
| 8 | The health address counts rows on every call | Code; p50 234 ms | `src/app/api/health/route.ts:12` | Neon compute | Low today | A monitor pointed at it would keep the database awake for good | Point monitors at the homepage, never at `/api/health` | None | Monitor settings |

### Probable

| # | Issue | Evidence | Resource | Severity | Next step |
|---|---|---|---|---|---|
| 9 | Test runs were the largest consumer on Vercel | Correlation above | Vercel CPU | High then | Tests no longer run against hosted deployments. Keep it so |
| 10 | Connections are closed after 30 s idle, so the first newsroom request after a pause needs about 7 round trips | Session checks of 1,560 to 1,625 ms after a pause, 231 to 252 ms otherwise; `src/payload.config.ts:30` | Newsroom speed | Low | Try a longer idle time on staging first: Neon closes idle connections when it suspends |

### Unverified

| # | Question | What is known |
|---|---|---|
| 11 | What loaded 10,637 Cloudinary images (1.04 GB) on 21 December | 144 images per real page view is not plausible for readers alone. Cloudinary's free plan shows no source addresses. If this happened every day, the plan's 25 credits would be used up within a month |
| 12 | Why two production processes run | One per host name (www and bare domain) fits the log. If both ever served www, a page copy in the second could be up to 5 minutes old after a publish. The data itself can no longer be, since both read the same change file |

## Top five consumers

| Then, on Vercel | Now, on Hostinger |
|---|---|
| 1. End-to-end tests against previews | 1. Neon compute kept awake by page refreshes (fixed in branch) |
| 2. Rendering all pages again after each save | 2. Page views recorded in the database: each wakes it for about 5 minutes (needed for the newsroom's statistics) |
| 3. Prefetching 279 pages per homepage view | 3. Newsroom sessions and polling (hidden tabs fixed in branch) |
| 4. 60-second refreshes caused by crawlers and scanners | 4. Cloudinary bandwidth |
| 5. AVIF encoding of images | 5. Image and page bytes sent by Hostinger, about 2.4 MB for a full first view of the homepage |

## Homepage requests: 352, now 71

The 352 were 279 link prefetches plus 73 real requests. The 71 are counted by the CI browser at 1,440 px; staging at 1,024 px made 78 when scrolled to the end. The staging run, by kind (compressed size):

| Kind | Requests | Size | Class |
|---|---:|---:|---|
| Page | 1 | 31 KB | Necessary |
| Styles | 4 | 24 KB | Necessary |
| Scripts | 10 | 166 KB | Necessary |
| Fonts | 7 | 167 KB | Four or five necessary; the extra serif weights are optional |
| Logo | 2 | 42 KB | Necessary; the second comes from the browser cache |
| Header banner image | 2 | 52 KB | One necessary, one **redundant**: the optimised picture and the video's poster are the same image in two files |
| Header banner video | 2 | 304 KB | Optional (design); the second is a partial request of the same file |
| Photos | 41 | 1,593 KB | Necessary, and loaded only when scrolled near. They show 17 different photos: the demo stories repeat photos at several sizes |
| Advertisements | 7 | 3 KB | Necessary for the business |
| Reader statistics | 2 | under 1 KB | Optional for the reader, necessary for the newsroom |

Of these 78, 71 are necessary, 6 optional and 1 redundant. No request is caused by a fault any more. The largest optional item is the header video. Removing it, or some fonts, changes the design, so nothing was changed.

## Checked and found sound

- No unbounded polling, no timers on the server, no internal HTTP calls, no connection leak (1 or 2 connections in use, pool limit 3).
- No sign of a memory leak: two processes held 327 and 98 MB without change over 8 minutes. That is a short window; see the monitoring plan.
- Unknown addresses share one stored page per language, so scanners cannot fill the cache.
- English and Bangla pages are prepared together from one set of rows, not read twice.
- Cloudinary photos are not optimised a second time by Next.js.
