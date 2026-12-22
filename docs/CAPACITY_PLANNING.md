# Capacity planning

These are estimates from small measurements, not promises. Production had 7 to 74 page views a day when they were made, so everything above about 1,000 visitors is an extrapolation. Expect errors of a factor of two, and more in the last two rows. They assume that the optimisation branch is deployed.

## Assumptions

| Quantity | Value | Basis |
|---|---|---|
| Pages per visitor and day | 3 | 74 views by 25 visitors on 21 December |
| Server CPU per page view, with its files | 100 ms (50 to 200) | 3 to 10 ms for a stored page in CI and production; the rest is files, statistics and refreshes. Assumed, not measured |
| Busiest hour | 12% of the day; its busiest minutes 3 times higher | Usual shape for a national news site; assumed |
| Visit length | 3 minutes | Assumed |
| Data sent by Hostinger per page view | 1 MB (0.5 to 2) | 2.4 MB for a full first homepage view, less for articles and repeat views |
| Cloudinary data per page view | 0.3 MB (0.1 to 1) | About 100 KB per photo on 21 December |
| Database statements per page view | 3 | View, reading time, advertisements (`src/analytics/core.ts`) |
| Database awake per visit | 7 minutes | 5 minutes until sleep plus the visit; visits spread over 16 hours |

## Estimates

| Visitors a day | Page views a day | CPU a day | Visitors at once, peak | CPU in the busiest minutes | Hostinger data a month | Neon a month | Cloudinary a month | Verdict |
|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 100 | 300 | 30 s | 1 | under 1% | 9 GB | $8 | 3 credits | Comfortable |
| 500 | 1,500 | 3 min | 3 | 1% | 45 GB | $13 | 14 | Comfortable |
| 1,000 | 3,000 | 5 min | 6 | 2% | 90 GB | $14 to $19 | 27 | Hosting comfortable; **Cloudinary's free plan ends about here** |
| 5,000 | 15,000 | 25 min | 30 | 8% | 450 GB | $19 | 135 | Good; Cloudinary Plus or a photo cache needed |
| 10,000 | 30,000 | 50 min | 60 | 15% | 0.9 TB | $19 to $39 | 270 | Pages good; **recording statistics reaches its limit** |
| 50,000 | 150,000 | 4 h | 300 | 75% | 4.5 TB | $19 to $39 | 1,350 | Beyond a safe margin on this plan |
| 100,000 | 300,000 | 8 h | 600 | 150% | 9 TB | about $39 | 2,700 | Not on this plan |

CPU percentages are of the plan's two cores. Neon adds newsroom hours on top. Memory grows little with traffic, because all visitors share one process and one set of stored pages: expect 400 to 800 MB for production, and check above 10,000 visitors.

## What gives way first

1. **Cloudinary's free 25 credits, at about 1,000 visitors a day,** or a few hundred if stories carry many photos. The date depends on photos per page more than on anything else.
2. **Statistics over a long distance, at about 10,000 visitors a day.** The app keeps at most 3 database connections, and each statement takes about 240 ms from the USA to Singapore, so about 12 statements a second fit through, or 4 page views a second. The busiest minutes of 10,000 visitors need 3. Readers would not notice, since pages do not wait for this, but the newsroom shares those connections and would slow down. Remedies, cheapest first: write statistics in groups, allow more connections, move the server to Asia.
3. **CPU, from about 30,000 to 50,000 visitors a day.** The remedy is to let the CDN store pages, which needs care so that publishing stays immediate, or a larger plan.
4. **Entry processes (60) and processes (120)** matter only when requests become slow, for example if Neon hangs.

## Verdict for Hostinger Business

Enough for today and, with a wide margin, for **about 5,000 visitors a day**. About 10,000 is realistic after the statistics change. Plan a larger setup when a normal week shows 20,000 visitors a day, or peaks above 40% CPU. The one shared risk is a sudden viral story: 5,000 visitors within one hour equals the busiest hour of a day with about 42,000 visitors. By the same assumptions it would use about 20% of the CPU on average and 60% in the busiest minutes.

## Improving these numbers

After two weeks in production, replace the assumptions with measurements: CPU per page view (hPanel CPU against the access log), pages per visitor and visit length (newsroom statistics), photos per page (Cloudinary credits divided by page views). If a load test is ever wanted, run it in GitHub Actions or on staging at an agreed time, never against production.
