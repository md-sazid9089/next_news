# Visual QA report

## Method and evidence
- Screenshots at 1920×1080, 1440×900, 1280×800, 1024×768, 768×1024, 430×932, 390×844, 360×800 for both the live site and
  the clone: `references/screenshots/original/` (local only, git-ignored) and `references/screenshots/clone/`.
- `tests/visual/geometry.mjs` probes landmark rectangles on both sites; results in `research/measurements/geometry-{1920,1440,1280}.md`.
- Visual side-by-side inspection of every section at 1440 and the first ~2600px at 390.
- Pixel-difference overlays were **not** produced: live headlines, imagery, ads and dates differ, so pixel diffs would
  measure content rather than layout. Claims below are geometric, not "pixel-perfect".

## Measured results @1440 (clone − original)
| Landmark | Delta |
|---|---|
| Top News heading / lead image / lead headline top | −2px |
| Top News thumbnail | +1×+1px (118×79 vs 117×78) |
| Lead image, Top News, rail column widths | 0px (449 / 343 / 460) |
| Spotlight heading | −2px |
| Feature heading | +5px |
| News From Your Area / Editor's Pick | +6px |
| In Case You Missed It / In Pictures headings | +10px |
| Opening block height | +14px (960 vs 946) |
| Total page height | +30px (7530 vs 7500, 0.4%) |

All column widths and thumbnail sizes are within the 2–4px target. Vertical drift accumulates to ≤10px by the last
section. At 1280 Top News thumbnails are +4×+2px; at 1920 section offsets differ because 1920 uses a wider container
(thumbnail ratio token applied).

## Probe artifacts (not real deviations)
`header:navRule` and `heading:Opinion/Business/Sports` match the reference's hidden sticky-nav copy (x=60), so the x
deltas are false; measured nav in the live header is x=20 w=934, clone x=20 w≈854 (clone nav is ~80px narrower because
of a smaller dropdown caret/padding). `heading:Entertainment` matches different elements.

## Known deviations
1. Headline typeface differs (Noto Serif condensed vs Denton Condensed): wrapping differs by up to one word in places.
2. Nameplate is a text recreation (≈35px blackletter) rather than the 220×64 logo.
3. Top nav is ~80px narrower than the reference.
4. Carousel track and some thumbnail aspect ratios are approximations (4:3 carousel images as measured; Spotlight small 3:2 inferred).
5. Spotlight section +6px; carousel/support column heights differ by content.
6. Mobile menu, search panel and sub-navigation styling are inferred from screenshots, not computed styles.
7. Reference PDFs unavailable. Ad creatives, imagery and copy are intentionally original.
8. Missing images/black regions in the live capture were not reproduced; imagery is local.

## Functional/QA results
ESLint clean · `tsc --noEmit` clean · Playwright 53 passed / 1 skipped (desktop-only hover test on mobile) · production
build 195 static pages · no horizontal overflow at 8 viewports · no console errors on the homepage at 1440 and 390.
