# Performance audit, 22 December 2026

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

## Hostinger, measured on staging with the new code

22 December 2026, commit `44252e4`, from a computer in Bangladesh. A few single requests per page, each on a new connection.

| Page | First byte, median | Complete | Time at the server, as Hostinger's CDN saw it |
|---|---:|---:|---:|
| Homepage | 661 ms | 763 ms | 0.20 to 0.26 s |
| Homepage in Bangla | 654 ms | 786 ms | 0.21 to 0.22 s |
| Articles (three) | 559 to 682 ms | 578 to 692 ms | 0.21 to 0.30 s |
| Section | 540 ms | 643 ms | 0.22 s |
| Search | 852 ms | 866 ms | 0.43 to 0.55 s |
| `/api/health`, one query | 857 ms | 857 ms | 0.43 to 0.45 s |
| Resized image, 96 KB | 596 ms | 842 ms | Served by the CDN |

- **Cache:** every public page came from the app's cache (`HIT`). Hostinger's CDN keeps images but not pages (`DYNAMIC`), so each page still travels from the USA.
- **Database:** a page with one query takes about 0.23 s longer than one without. That is the distance between the USA and Singapore, not slow queries.
- **After idle:** the first request that needs the database took 2.2 to 2.6 s at the server.
- **Phone** (412 px, headless Chrome, two runs): largest element after 1.5 and 3.1 s on the computer's own connection. With simulated slow 4G and a four times slower processor, 8.7 s in the one run that completed. No layout shift. The page is about 1 MB in 40 requests.

Connection times from the same computer:

| To | Time |
|---|---:|
| Hostinger server, USA | 274 ms |
| AWS Singapore, where Neon runs | 64 ms |
| AWS Mumbai | 56 ms |

## Server location: recommendation

Move the plan to **Asia (Singapore)**, which hPanel offers for this plan. It puts the server beside the database and cuts the connection from Bangladesh from about 274 to about 64 ms. Expect the 0.23 s per query to almost disappear; this is a projection, not a measurement.

- The whole plan moves, including `pepta.shopping`, `bebshax.com` and the other sites on it.
- hPanel is locked for up to 4 hours, one transfer is allowed every 30 days, the address changes, and temporary addresses stop working. Hostinger names no fee in its article, and no price was shown before the final step, which was not opened.
- `pepta.shopping` is behind Cloudflare, so its origin address there must be changed by hand if it is this server's address. `bebshax.com` uses Hostinger's CDN names.
- Best done before the domain moves, so that DNS changes only once.
