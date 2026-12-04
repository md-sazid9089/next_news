# Website audit

Method: Chromium (Playwright) via normal public access; no protections bypassed. Captured the homepage at 1920, 1440,
1280, 1024, 768, 430, 390 and 360 px; extracted computed styles and geometry with `getComputedStyle` and
`getBoundingClientRect`. Only geometry/styling was taken; no copy or images were reused.

## Reference availability
- **Live site:** reachable. All 12 listed routes returned HTTP 200: /news /opinion /business /sports /lifestyle /culture
  /slow-reads /youth /todays-news /top-news-center /ds-multimedia /about-us.
- **PDFs** (`original-homepage.pdf`, `Daily_Star_Homepage_Structure.pdf`, `Daily_Star_Homepage_Continuous_Wireframe.pdf`):
  **not found** in the repo, session inputs or filesystem. Section order and composition were taken from the live
  homepage, which matches the brief's section list.

## Observed homepage order (desktop)
1. Grey ad band (128px) with centred 728×90 leaderboard
2. Header: left nameplate, date beneath, two 64px-thumbnail stories at right
3. Nav row (51px, 1px navy rule) + utilities (search, বাংলা, E-paper, Today's News, profile, hamburger)
4. Opening grid: Top News (7) | Lead + carousel | Supporting | Ad rail — 12-col, gap 10px, spans 3/4/2/3
5. Full-width campaign strip
6. Spotlight: 2 large + 4 small + 300px ad column
7. Opinion / Business / Sports / Entertainment columns
8. Feature: 4 overlay columns
9. News From Your Area bar
10. Editor's Pick / Slow Reads tabs | Star Multimedia panel
11. In Case You Missed It
12. In Pictures mosaic · Footer

## Behaviour
- Nav dropdowns: white panel, 6px padding, shadow `0 20px 25px -5px / 0 8px 10px -6px @30%`; link turns navy on hover.
- Header: desktop nav row scrolls away and a 56px sticky bar appears; ≤1024px the 73px header is sticky.
- Hamburger: full-screen white panel (below the 73px header on mobile; accordion on mobile).
- Carousel: 300ms transform slide, two cards per view, 10px dots, 24px navy circular arrows.
- Tabs: pill track with sliding white indicator.
- Breakpoint: desktop layout ≥1025px; ≤1024px stacks to a single column ≤718px wide.
- Section order on mobile: lead → carousel → Top News → supporting (2-up) → ad rail → Spotlight …

## Article template (sampled)
Reading column 736px at x=352 (1440), H1 44px/44px, body 17px/25.5px, Editor's Pick rail left, ads + Related right.
URL shape `/{section}/{sub}/news/{slug}`; authors at `/author/{slug}`.
