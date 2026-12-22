# Infrastructure cost analysis

Read on 22 and 23 December 2026. Prices come from each provider's public pages on that date; usage comes from the accounts. US dollars, without tax.

## What is used today

| Service | Plan | Used | Allowance | Cost driver |
|---|---|---|---|---|
| Hostinger | Business Web Hosting, USA | Peak hour: CPU 6%, memory 439 MB, 37 processes, for all 5 sites | 2 cores, 3,072 MB, 120 processes, 50 GB | Fixed price |
| Neon, The Next News production | Launch | 29.84 CU-hours since 15 December, 35 MB, 1.19 GB transfer | Pay as used; 500 GB transfer included | Hours awake |
| Neon, OrderFit (another product, same bill) | Launch | 13.88 CU-hours | Same | Hours awake |
| Neon, preview database | Separate free project | 13 MB, sleeps when idle | 100 CU-hours | None |
| Cloudinary | Free | 1.54 of 25 credits: 1.18 GB bandwidth, 0.2 GB storage, 246 transformations | 25 credits per 30 days | Bandwidth |
| GitHub Actions | Public repository | Tests and measurements of each pushed change | Free for public repositories on standard runners | None |
| Vercel | Hobby, paused | 4 h 35 m of 4 h Active CPU | Pause ends 21 January 2027 | Do not upgrade; the site no longer needs it |

## Neon

Neon charges $0.106 per CU-hour on Launch and $0.35 per GB-month. The production compute is set to 0.25 to 0.5 CU and sleeps after 5 minutes without a query. The bill since 15 December is **$4.62: $3.16 for The Next News and $1.47 for OrderFit**. Storage and transfer cost practically nothing.

The database holds 10 MB and answers in about a millisecond. The bill is almost entirely time awake:

| State | CU-hours a month | Cost a month |
|---|---:|---:|
| Always awake at 0.25 CU (the situation since go-live) | 182 | $19.35 |
| Always awake at 0.5 CU (upper bound with today's settings) | 365 | $38.70 |
| Average of 15 to 22 December | 117 | $12.40 |

### What kept it awake

A query at least every 5 minutes is enough to prevent sleep. Pages refresh every 5 minutes, each refresh asked the database one question, and the uptime monitor opens the homepage every 30 seconds. The monitor alone therefore cost up to about **$19 a month in Neon time**, while costing Hostinger next to nothing (about 26 seconds of server time a day). Crawlers have the same effect without the monitor: on 21 December, on Vercel, the database was awake for all 24 hours.

### After the branch is deployed

Refreshes no longer ask the database unless someone has published, or an hour has passed. What still wakes it:

| Cause | Awake a day | Cost a month |
|---|---:|---:|
| Hourly check, driven by the monitor or crawlers | about 2 h | $1.60 |
| Readers, at today's 25 a day (each page view is recorded) | about 4 h | $3.20 |
| Newsroom work, assuming 4 hours a day | about 4 h | $3.20 |

These overlap, so expect **about $4 to $8 a month** at today's traffic instead of about $19. With more readers the saving shrinks, because every page view is recorded: from about 500 visitors a day the database is awake for most of the day whatever we do. See [CAPACITY_PLANNING.md](CAPACITY_PLANNING.md).

## Estimated monthly total at today's traffic

| Item | Now | With the branch |
|---|---:|---:|
| Neon, The Next News | $19 | $4 to $8 |
| Neon, OrderFit (at its pace since 15 December) | $6 | $6 |
| Cloudinary | $0 | $0 |
| Vercel | $0 | $0 |
| **Usage-based total** | **about $25** | **about $10 to $14** |

Add the fixed price of Hostinger. The account's renewal price was not read; reviews quote $17 to $19 a month for Business at renewal, and less during the first term. Check it under Billing in hPanel.

## Cloudinary

One credit is 1 GB of bandwidth, 1 GB of storage or 1,000 transformations. Bandwidth is the only part that grows.

- 21 December used 1.04 GB in 10,637 requests, of unknown origin. Every day like that would need 31 credits in 30 days, more than the free 25.
- Cloudinary calls its limits soft and asks customers to upgrade; the next plan, Plus, is listed at $89 a month billed yearly or $99 monthly. It would be the largest cost jump of the whole site.
- Uploads are limited to 2,400 px, delivery uses six fixed widths with automatic quality, and nothing is optimised twice. Seven of nine production originals are PNG, up to 3.25 MB. Only storage is affected (11 MB in total), because readers get JPEG.
- Before paying for Plus, serve photo bytes through the site's own CDN so that Cloudinary sends each size once. This needs a design of its own (private originals, removal of deleted photos) and is not worth building at today's traffic.

## Is moving the server to Singapore worth it?

Not for cost: Neon and Hostinger charge the same. For speed, it would remove about 230 ms from each database round trip, and shorten the trip to readers in Bangladesh for pages, which Hostinger's CDN does not store.

After the branch, readers no longer wait for the database when they open pages, search or load photos, so the main gain left is for the newsroom, where one action makes several round trips. **Recommendation: not now.** Deploy the branch, measure for two weeks, and move only if the newsroom still feels slow or readers' first response stays above about half a second. The location belongs to the whole plan, including the other sites.

## Decisions for the owner

1. Raise the Neon spending alert from $2 to about $25, so that it signals something unusual. It is an alert, not a stop: Neon keeps running and charging.
2. Decide whether OrderFit's database belongs on this bill.
3. Leave the 0.5 CU maximum as it is; it caps the worst case at about $39. The idle `preview` and `backup-pre-release-2026-12-11` branches in the production project allow up to 8 CU. They cost nothing while asleep, but lowering their maximum to 0.25 CU removes a risk.

Sources: [Neon plans](https://neon.com/docs/introduction/plans), [Vercel Hobby plan](https://vercel.com/docs/plans/hobby), [Cloudinary pricing](https://cloudinary.com/pricing), [Hostinger Node.js limits](https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/), [Hostinger renewal prices, third party](https://www.activepieces.com/blog/hostinger-pricing-2026-intro-vs-renewal-costs.md).
