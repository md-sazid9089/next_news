# Monitoring and prevention

The aim is to notice a problem days before a limit is reached, without a monitor becoming the problem. Nothing here needs a paid tool or new code, and nothing polls the database.

## Rules for any monitor

- Watch `https://www.nextnews.online/`, never `/api/health`. The homepage comes from the page cache; the health address queries Neon on every call.
- One check every 1 to 5 minutes is enough. The current check every 30 seconds is harmless to Hostinger. Before the optimisation branch is deployed it keeps Neon awake; afterwards it adds about 2 hours a day at most.
- An interval below 5 minutes has a benefit: Hostinger stops the app after 300 seconds without a request, and the next visitor waits for it to start.
- Let the monitor look for the words "The Next News" in the page, so that an error page counts as down.
- Open `/api/health` by hand, or at most once a day, to test the database.

## What to watch

Limits are those of the current plans. "Normal" is what was measured on 22 and 23 December 2026.

| Signal | Where | Normal | Warning | Critical | First action |
|---|---|---|---|---|---|
| Site available | Uptime monitor | 200 | 2 failures in a row | 5 minutes down | hPanel, Deployments and Runtime logs; then [ROLLBACK.md](ROLLBACK.md) |
| Response time of the homepage | Uptime monitor | 0.2 to 0.5 s | over 1.5 s for 15 min | over 5 s | Check CPU and processes |
| CPU (all sites) | hPanel, Resources usage | 1%, peaks 6% | 40% for an hour | 80% for 10 min | Access log: who is asking for what |
| Memory (all sites) | Same | 245 to 440 MB | 1,500 MB | 2,500 MB of 3,072 | Restart the app; compare a week of graphs for a steady climb |
| Processes | Same | 20 to 37 | 80 | 110 of 120 | Look for a build running beside the site |
| Entry processes | Same | 2, peak 5 | 25 | 50 of 60 | Slow requests are piling up: check Neon |
| Neon compute | Console, project page | See cost report | 6 CU-hours a day (always awake) | 12 CU-hours a day | Operations list: does it ever suspend? |
| Neon bill | Email from Neon | Under $15 a month for both projects | $25 | $40 | Which project, which branch |
| Neon connections | Console, Monitoring | 1 or 2 | 10 | 50 of 225 | Look for a second copy of the app |
| Neon transfer | Console | 1.2 GB in 8 days | 5 GB a week | 20 GB a week | Someone reads full tables: see section 16 of [MASTER_PROJECT_CONTEXT.md](MASTER_PROJECT_CONTEXT.md) |
| Cloudinary credits | Dashboard | 1.5 of 25 | 12 | 20 | Which day jumped; is it readers or a bot |
| Application errors | hPanel, Runtime logs | Only "no request in 300 seconds, exit" | Any repeated error | Error on every request | Roll back the deployment |
| Page refreshes and slow requests | hPanel, Access logs | Pages p95 32 ms | Pages p95 over 500 ms | Over 2 s | Compare with Neon status |
| Traffic spike | Newsroom statistics against the access log | 25 visitors a day | Requests up 5 times, readers not | CPU also up | Block the address in hPanel |

**Set these up once (owner, about 10 minutes):**

1. Neon, Billing: spending limit $25.
2. Uptime monitor: address and keyword as above, interval 1 to 5 minutes, alert by email.
3. Cloudinary, Settings, Notifications: usage alerts, if the plan offers them.
4. A calendar reminder every Monday: the five-minute check below.

**Weekly check:** hPanel Resources usage over 7 days, Neon CU-hours of the week, Cloudinary credits. Write the three numbers in a list. A number that doubles without more readers is the early warning that was missing in December.

## Preventing a repeat of the Vercel outage

| Cause | Prevention | Where |
|---|---|---|
| Tests against hosted deployments | The full suite runs only inside GitHub Actions with its own database. The old workflow against Vercel previews starts only by hand | `.github/workflows/node-server.yml` |
| Changes that multiply work | Every push to a work branch is measured against `main`: CPU, database questions, requests per homepage view | `tests/perf/measure.mjs` |
| Prefetching returns | A test fails when links prefetch without being pointed at | `tests/admin/freshness.spec.ts` |
| Drafts expire public pages | A test fails when a draft save removes a page from the cache | Same file |
| Nobody noticed the usage | Thresholds and the weekly check above | This document |
| One limit stops everything | Hostinger slows a busy site down instead of pausing it for a month. Vercel stays paused until 21 January 2027, so it cannot serve as a fallback before then | [ROLLBACK.md](ROLLBACK.md) |

**Before merging a change that touches caching, publishing, images or links,** read the "measure against main" summary of its workflow run. Ask for a reason if server CPU, requests per homepage visit or database statements rise by more than 20%.

## After deploying the optimisation branch

1. Publish a test change and open the page in a private window: it must appear at once.
2. In Neon, Monitoring, System operations: "Suspend compute" should appear again within the hour when nobody works in the newsroom.
3. Compare CU-hours a day for a week with the 6 a day of an always-awake database.
4. If anything looks wrong, set `TNN_RECORDS_TRUST_SECONDS=0` in hPanel and redeploy. The site then asks the database on every render, as before.
