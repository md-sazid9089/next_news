# Responsive analysis

Measured on the live site (container / columns / sizes):

| Viewport | Container | Opening grid columns | Lead h1 | Header |
|---|---|---|---|---|
| 1920 | 1520 @ x200 | 373 / 500 / 245 / 373 | 44 | 110 |
| 1440 | 1400 @ x20 | 343 / 460 / 225 / 343 | 44 | 110 |
| 1280 | 1200 @ x40 | 293 / 393 / 192 / 293 | 44 | 110 |
| 1100–1025 | 100% − 32 | scales down | 44 | 110 |
| 1024–641 | single column ≤718px, centred | stacked | 30 | 73 sticky |
| ≤640 | single column, 12px gutters | stacked | 30 | 73 sticky |

Clone behaviour: ≥1025 multi-column; ≤1024 single column (`.desktop-only` / `.mobile-only` utilities, `responsive.css`).
Mobile story order: lead → carousel → Top News → supporting (2-up grid) → ad rail → Spotlight (stacked) → category columns
(stacked) → Feature (336/320 overlays) → area search (stacked) → Editor's Pick → Multimedia → ICYMI → In Pictures (centre first,
2-up). Carousel shows 1.5 cards on ≤640. Top ad band is hidden padding on ≤1024; nav collapses to a hamburger with accordion.
Verified: zero horizontal overflow at all eight viewports.
