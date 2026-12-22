# Production performance report

Measured 22 to 23 December 2026. Production was only observed, with a handful of single requests; it was not load tested. The controlled comparison ran in GitHub Actions ([run 51128485094](https://github.com/md-sazid9089/next_news/actions/runs/51128485094)).

## Hostinger: what the plan really uses

hPanel shows the whole plan: five sites, of which The Next News has two (production and staging).

| Resource | Average, first hour | Peak | Limit |
|---|---:|---:|---:|
| CPU | 1% | 6% | 100% (2 cores) |
| Memory | 245 MB | 439 MB | 3,072 MB |
| Processes | 20 | 37 | 120 |
| Entry processes | 2 | 5 | 60 |
| Disk reads and writes | 35 KB/s | 788 KB/s | 20,480 KB/s |
| Disk operations | 1 | 17 (53 in 30 days) | 512 |
| Disk space, files | | 0.85 GB, 25,498 | 50 GB, 600,000 |

- **Whose use it is.** For the 30 days before The Next News arrived, all graphs were at practically zero. The other three sites do not affect capacity.
- **Idle.** With only the uptime monitor and bots, CPU stays near 1% and memory near 390 MB for all sites. Production held 327 MB and 98 MB in two processes, staging 175 MB.
- **Restarts.** None unexpected. The app stops by itself after 300 seconds without a request.
- **Errors.** No throttling, no timeout, and one 503 while the domain was being switched. The 404 and 403 answers went to scanners.

### Requests in the first 29 minutes of production

| Source | Requests | Share |
|---|---:|---:|
| Our own go-live checks | 853 | 56% |
| Scanners and unknown clients | 383 | 25% |
| Staff and browsers in Bangladesh | 123 | 8% |
| Declared bots | 89 | 6% |
| Homepage poll every 30 seconds (the owner runs a monitor at this rate) | 64 | 4% |

### Server time by kind of request

| Kind | p50 | p95 | p99 | Samples | Database |
|---|---:|---:|---:|---:|---|
| Page | 9 ms | 32 ms | 317 ms | 998 | Only when a page is refreshed |
| Static file | 6 ms | 436 ms | 858 ms | | No |
| Resized image | 9 ms | 203 ms | 229 ms | 78 | No |
| Photo address `/img/…` | 235 ms | 247 ms | 960 ms | 21 | Every request before this branch |
| Search | 241 ms | 252 ms | 252 ms | 10 | Every request before this branch |
| Newsroom | 17 ms | 1,625 ms | 2,101 ms | 44 | Yes |
| Health check | 234 ms | 2,641 ms | | 14 | Yes |

A round trip between the server in the USA and the database in Singapore takes about 230 ms, and it dominates every row that says yes. Rows with fewer than 100 samples show the order of size only.

Pages reach Hostinger's CDN but are not stored there, so each comes from the USA: 0.21 to 0.30 s until the first byte between the CDN and the server. Scripts, fonts and images may be stored.

## Before and after the optimisation

`main` (`44252e4`) and the branch were built and run one after the other on the same machine: Node 22, `next start`, Postgres 17 beside the server, 105 stories.

| Scenario | Content queries before | after | CPU before | after | p50 / p95 / p99 before | after |
|---|---:|---:|---:|---:|---|---|
| 40 searches, spaced | 40 | **0** | 690 ms | 630 ms | 14 / 19.5 / 23.2 ms | 12.8 / 16.7 / 18.3 ms |
| 40 photo addresses, spaced | 41 | **1** | 520 ms | 310 ms | 3.8 / 6 / 40 ms | 2.9 / 4 / 34.2 ms |
| Homepage every 30 s for 10.5 minutes | 2 | **0** | 820 ms | 770 ms | | |
| 12 pages every 5 s for 130 s | 5 | 4 | 2,870 ms | 2,820 ms | | |
| 80 articles, first opening | 10 | 4 | 2,880 ms | 3,360 ms | | |
| 200 × homepage, English | 0 | 0 | 1,600 ms | 1,650 ms | 8.2 / 15.3 / 20.6 ms | 8.4 / 16.5 / 18.9 ms |
| 200 × homepage, Bangla | 0 | 0 | 2,070 ms | 2,110 ms | 10.5 / 17.4 / 20.1 ms | 10.7 / 19.5 / 23.2 ms |
| 200 × section page | 0 | 0 | 990 ms | 1,040 ms | 4.9 / 8.1 / 14.2 ms | 5.4 / 11 / 16 ms |
| 200 × article, English | 0 | 0 | 680 ms | 670 ms | 3.3 / 5.2 / 9.1 ms | 3.5 / 5 / 11.6 ms |
| 200 × article, Bangla | 0 | 0 | 780 ms | 810 ms | 3.5 / 6 / 12.3 ms | 3.8 / 5.5 / 12.1 ms |
| 20 × newsroom dashboard | 88 | 88 | 270 ms | 380 ms | 10.9 / 17.3 / 32.3 ms | 11.5 / 25.7 / 34.6 ms |
| 10 × publish or unpublish, until readers see it | 269 | 269 | 1,270 ms | 1,340 ms | 48 / 59 / 59 ms | 47 / 64 / 64 ms |
| One idle minute | 0 | 0 | 0 ms | 0 ms | | |
| Whole run | | | 24.2 s | 25.1 s | | |

How to read this:

- **The gain is in database use, not CPU.** Total CPU is the same within the spread of single runs (+3.5%). Searches, photo addresses and refreshes of unchanged pages no longer ask the database.
- **The two queries in the polling row matter most.** On Neon, one query every five minutes is what separates a database that sleeps from one that runs all day.
- **Speed gains look small here because the database is beside the server.** In production each avoided query saves about 230 ms, so photo addresses and searches should fall from about 240 ms to about 10 ms. That is a prediction until the branch is deployed.
- **Publishing is as immediate as before:** about 50 ms in this setup, in both versions.
- **Memory** ended at 363 MB before and 378 MB after. It rose with the pages visited and stayed level in the last 12 minutes. Weeks of production graphs are needed to exclude a slow leak.
- One homepage visit made 71 requests before and 72 after. No homepage code changed; lazy loading of one photo differs between runs.
- Cache hits: 400 of 400 repeated article views in both versions.

## What changed in the branch

| Change | Files |
|---|---|
| A finished write leaves a token in a file shared by the server's processes. While it is unchanged, the last answer of the database is trusted, for at most an hour | `src/cms/changeSignal.ts`, `src/cms/store.ts`, `src/cms/client.ts` |
| Newsroom tabs in the background no longer ask for their session; they ask at once when shown again | `src/admin/components/shell/AdminShell.tsx` |
| The reader statistics remove their last page listener | `src/components/analytics/Tracker.tsx` |
| More measurements, and a test with two server processes | `tests/perf/`, `tests/admin/freshness.spec.ts`, `tests/unit/changeSignal.test.ts` |

Page lifetimes, design, image quality, texts, sign-in, permissions, the publishing workflow and search engine settings are unchanged. There is no migration.

**The one trade-off.** Records edited outside the application, for example by hand in the Neon SQL editor or by a script on another computer, reach the public site within an hour instead of 5 minutes. Any save in the newsroom shows them at once. The same applies if a second copy of the site on another host writes to the same database. `TNN_RECORDS_TRUST_SECONDS=0` restores the old behaviour; hosts without a shared disk (Vercel) keep it automatically.

## Tests

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Staff sign-in, part 1 | 83 | 0 | 7 |
| Staff sign-in, part 2 | 71 | 0 | 12 |
| Shared-key sign-in, newsroom, freshness | 42 | 0 | 4 |
| Type check, lint, unit and integration tests | all | 0 | |

Skipped tests need a condition that does not exist in that run, for example a desktop-only test in the mobile project. The reasons are in [TEST_RESULTS.md](TEST_RESULTS.md).

Not measured: the branch on Hostinger, real phones, and Neon's own compute time after the change. The first and last need a deployment.
