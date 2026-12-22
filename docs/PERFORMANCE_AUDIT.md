# Performance audit, 22 December 2026

Newer measurements, production usage and the cause of the Vercel outage: [RESOURCE_ROOT_CAUSE_ANALYSIS.md](RESOURCE_ROOT_CAUSE_ANALYSIS.md) and [PRODUCTION_PERFORMANCE_REPORT.md](PRODUCTION_PERFORMANCE_REPORT.md).

## Method

`main` (`b85e9ec`) and the migration branch were built and measured one after the other on the same GitHub Actions machine: Node 22, `next start`, Postgres 17 in a container, the bundled 105 stories, shared-key sign-in. `tests/perf/measure.mjs` reads the server's CPU time from `/proc`, the statements on the content table from `pg_stat_statements`, and a real browser's requests. The `Node server tests` workflow repeats it on every push ([run used here](https://github.com/md-sazid9089/next_news/actions/runs/51088213961)).

These are single runs on a machine faster than shared hosting, with the database beside the server. Compare the two columns with each other; do not read them as Hostinger's times. No load test was run against any public site.

## Before and after

| Scenario | Measure | Before | After | Change |
|---|---|---:|---:|---:|
| One homepage visit, scrolled to the end | Server CPU | 6,320 ms | 1,080 ms | −83% |
| | Requests to the server | 352 | 71 | −80% |
| | Link prefetches | 279 | 0 | |
| | Content queries | 90 | 0 | |
| 5 draft saves, 20 public pages opened after each | Server CPU | 3,120 ms | 1,000 ms | −68% |
| | Page views that needed a new render | 100 of 100 | 0 of 100 | |
| 200 unknown addresses | Server CPU | 5,440 ms | 430 ms | −92% |
| | Content queries | 435 | 1 | |
| 80 articles, first opening | Server CPU | 2,600 ms | 1,980 ms | −24% |
| | Content queries | 257 | 8 | −97% |
| 60 searches | Server CPU | 870 ms | 640 ms | −26% |
| | Content queries | 126 | 2 | |
| 12 pages opened every 5 s for 130 s | Server CPU | 3,370 ms | 2,660 ms | −21% |
| | Content queries | 98 | 5 | −95% |
| 12 bundled images resized | Server CPU | 5,880 ms | 1,010 ms | −83% |
| | Bytes sent | 523 KB | 854 KB | +63% |
| Whole measurement | Server CPU | 29,880 ms | 10,700 ms | −64% |
| | Memory at the end | 568 MB | 373 MB | −34% |
| `pnpm build` | Time | 17.2 s | 17.0 s | none |

The image row is a trade: AVIF files are smaller but took almost six times the CPU to make. Each result is kept for 30 days, and Cloudinary photos, which are most newsroom photos, never pass through this step. To favour bandwidth instead, add `image/avif` back in `next.config.ts`.

## What changed

- Links are prefetched when a reader points at, touches or focuses them, not whenever they scroll into view.
- A newsroom write expires public pages only when readers can see its effect.
- Cleaned and sorted stories are reused until a record changes. One small query per render checks for that.
- Pages refresh every 5 minutes instead of every minute. Publishing still expires them at once, and scheduled moments are still exact.
- Unknown addresses share one not-found page per language.
- Campaigns, contact details and image addresses come from the same cache as stories.

The test suite also found a fault that these longer lifetimes would have made worse: a page rendered within 250 ms of a publish could keep the previous version, because pages and the newsroom API each remembered the state of the database separately. They now share it.

## Hostinger, measured on staging before the new code

| Measure | Value |
|---|---|
| Plan use over one hour, all sites | CPU 5% at peak, memory 108 MB at peak of 3,072 MB |
| Highest use in 24 hours | Memory, 226 MB (8%) |
| Disk, files | 0.5 of 50 GB, 14,907 of 600,000 |
| First byte, cached homepage | 0.52 s, of which 0.22 s is the connection |
| First byte, `/api/health` (database query) | 0.75 to 0.78 s |
| First byte, search | 1.01 to 1.02 s |

The times were taken from the owner's computer, seven single requests, not a load test. The memory graph falls to zero between visits, so the process seems to stop when idle; the next visitor then waits for it to start.

The server is in the USA, the database in Singapore. That distance is the largest remaining cost of any page that needs the database, and no code change removes it. See "Server location" in [HOSTINGER_MIGRATION.md](HOSTINGER_MIGRATION.md).
