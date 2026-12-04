# Design system

All tokens live in `src/styles/tokens.css`. **M** = measured from the live site, **I** = inferred.

## Typography
| Role | Reference | Clone | Status |
|---|---|---|---|
| Headlines | Denton Condensed (proprietary) | Noto Serif, `font-stretch: 66%` | **Substitute** — set width/colour differ slightly |
| Body | IBM Plex Serif 17/25.5 | IBM Plex Serif | M |
| UI/meta/nav | Inter 600/500, 12px & 10px uppercase | Inter | M |
| Nameplate | Logo artwork | UnifrakturMaguntia live text + "Unofficial educational clone" tag | Educational recreation |

Sizes (M): lead 44/44 (30 mobile) · section title 30/30 (28) weight 700 · feature/ICYMI/Spotlight lead 28 (+0.84px) ·
cards 20 (+0.6px) · aside cards 19 · masthead stories 16 (+0.48px) · Editor's list 24 · tabs 18/27 · counters 42 ·
intro 15/16.5 · meta 10/12 · nav 12/16 · body 17/25.5 · footer 16 · copyright 14/20.

## Colour (M)
text `#28303b` · headline `#040d33` · title `#131313` · red `#c20015` · meta `#3c4758` · muted `#475467` ·
border `#d3d6db` · light border `#edeef0` · surface `#edeef0` · "More" buttons `#0b0b60` (sampled pixel) ·
copyright `#828388` · district heading `#374151`.

## Layout (M)
Container 1400 @1440 / 1520 @1920 / 1200 @1280 · gutters 20/200(centred)/40 · opening grid gap 10 · section grids gap 32 ·
section spacing 80 · title wrapper 52px with rules at 41px and 46px + 1px bottom border, 40px below · header 110 (73
mobile) · nav 51 · sticky bar 56 · ad rail 300 · thumbnails 117×78 (Top News, scales ~34.4%), 110×62 (columns), 64×64 (masthead).

## Effects
No card shadows or radii except: dropdown shadow, tab indicator (8px radius), carousel dots/arrows (circles).
Gradients only on overlay cards (feature `transparent→#000`, gallery `0%@15%→70%@102%`).

## Z-index
sticky header 21 · dropdowns 30 · full-screen menu 35 · search panel 40.

## Inferred / unmeasured
Breakpoint switch for 1520px container (~1600), hover underline treatments, mobile menu typography (24px), search panel
styling (the live search overlay was not captured), sub-navigation bar on section pages (Inter 11px, from a screenshot).
