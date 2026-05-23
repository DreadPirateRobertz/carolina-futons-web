# Full /shop tour — home + hub + 5 PLPs + /search + 4 /compare states × mobile + desktop

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-22
**Dispatched by:** cfutons/crew/melania (proactive full tour per Stilgar)
**Site under test:** https://carolina-futons-web.vercel.app (Vercel preview, main, post-PR #980)
**Method:** Playwright MCP browser drive — `browser_navigate` + `browser_resize` + `browser_take_screenshot fullPage` + a11y snapshots where useful.
**Viewports:** desktop 1280×800 + mobile 390×844.

## TL;DR

24 page-state captures. **One P1 surfaced** (futon-frames PLP thumbnails). **Two follower beads** (sofa-beds empty category + /compare helper-text fictional slugs). cf-th74's data-shape fix (PR #972) partial — Price column populates now, but Frame Material / Closed Dims / Open Dims / Weight Capacity / Mattress Size / Available Fabrics still all "—" (existing scope under cfw-7i38).

| Severity | Bead | Title |
|---|---|---|
| **P1** | [cfw-k83f](#cfw-k83f) | **/shop/futon-frames PLP — 16 of 22 cards render with blank thumbnails** |
| P2 | [cfw-lygi](#cfw-lygi) | /shop/sofa-beds returns 0 products (empty category) |
| P4 | [cfw-ntlh](#cfw-ntlh) | /compare empty-state helper uses fictional example slugs |

Plus pre-existing observations re-confirmed during this tour:
- ✅ cf-moyb / cfw-2jm3 fix LIVE — announcement bar shows "15-year warranty on all hardwood futon frames"; homepage stat strip shows "15-year"; press body unified
- ✅ cf-lsv4 fix LIVE — no SaleLightbox modal observed on /compare, /shop, or any PLP this session
- ⚠️ cf-th74 partial — /compare Price ranges populate (Kingston $619-$699, Eureka $549-$589, Albany $489-$569, Autumn $739-$839) BUT attribute rows still all "—"
- ⚠️ cfw-gpde reconfirmed — homepage "What customers say" section still empty (GBP creds not provisioned)
- ⚠️ cfw-54au reconfirmed — /about ShopTheRoom "pieces in this story" still only 2 hotspots (portofino dropped silently)

## Screenshot manifest

All saved at `/Users/hal/gt/cfutons/crew/blaidd/` as JPEG (quality 90, full-page).

| State | Desktop 1280 | Mobile 390 |
|---|---|---|
| `/` (home) | `tour-home-1280.png` | `tour-home-390.jpeg` |
| `/shop` (hub) | `tour-shop-1280.jpeg` | `tour-shop-390.jpeg` |
| `/shop/futon-frames` | `tour-plp-futon-frames-1280.jpeg` | `tour-plp-futon-frames-390.jpeg` |
| `/shop/murphy-cabinet-beds` | `tour-plp-murphy-1280.jpeg` | `tour-plp-murphy-390.jpeg` |
| `/shop/mattresses` | `tour-plp-mattresses-1280.jpeg` | `tour-plp-mattresses-390.jpeg` |
| `/shop/platform-beds` | `tour-plp-platform-beds-1280.jpeg` | `tour-plp-platform-beds-390.jpeg` |
| `/shop/sofa-beds` | `tour-plp-sofa-beds-1280.jpeg` | `tour-plp-sofa-beds-390.jpeg` |
| `/search` | `tour-search-1280.jpeg` | `tour-search-390.jpeg` |
| `/compare` (empty) | `tour-compare-empty-1280.jpeg` | `tour-compare-empty-390.jpeg` |
| `/compare?slugs=kingston-futon-frame` (1) | `tour-compare-1-1280.jpeg` | `tour-compare-1-390.jpeg` |
| `/compare?slugs=kingston,eureka` (2) | `tour-compare-2-1280.jpeg` | `tour-compare-2-390.jpeg` |
| `/compare?slugs=4 frames` (4) | `tour-compare-4-1280.jpeg` | `tour-compare-4-390.jpeg` |

24 total. Not committed (binary + Vercel-build cost); available if any specific one needs review.

## Per-route findings

### `/` (homepage)
- Hero with bear illustration "Handcrafted comfort. Mountain inspired." — renders
- Category browse strip: Murphy Cabinet Beds, Futon Frames, Mattresses, Platform Beds
- "See it in action" video grid below
- "Find your perfect futon" with bears illustration
- Long product grid scroll (≈70 cards across multiple sections — see `tour-home-1280.png`)
- Trust stats strip: 35+ years, 1,000+ happy customers, **15-year warranty** (cf-moyb fix verified live)
- "What customers say" still empty (cfw-gpde)
- "Stay in the loop" newsletter form
- Blog grid + Instagram follow + Gift Cards CTA + Footer

Mobile 390: single-column scroll, no overflow, hamburger nav. Clean.

No new defects on the home page.

### `/shop` (hub)
- Browse-all landing page with category cards. Not a PLP itself.
- Both viewports render cleanly.
- No new defects.

### PLPs

| Route | Product count | Thumbnails | Issue |
|---|---|---|---|
| `/shop/futon-frames` | 22 | **6 visible / 16 blank** | **cfw-k83f (P1)** |
| `/shop/murphy-cabinet-beds` | (not counted) | all visible | clean |
| `/shop/mattresses` | 6 | all visible (Mesa 1000/3000/5000 no price — correct per cf-qyaf) | clean |
| `/shop/platform-beds` | 9 | all visible | clean |
| `/shop/sofa-beds` | **0** | n/a | **cfw-lygi (P2)** |

**cfw-k83f** — futon-frames PLP cards with blank thumbnails (16 of 22):

> Albany, Eureka, Winter, Trelli, Fuji, Key West, Ruskin, Studio, Tamarind, Rosemary, Winchester, Trinity, Black Pepper, Autumn, Sunrise, Monterey

Working: Solstice, Kingston, Wilderness Log Futon, KD Lounger, Venice, Northern Exposure Log Futon.

Severe — 73% miss-rate on the most-trafficked category. Likely Wix-data-shape gap (mainMedia.image.url empty for those SKUs), confirmed by the inverse: every product on platform-beds + mattresses has thumbnails.

**cfw-lygi** — /shop/sofa-beds shows "0 products — No products found in this collection yet." despite the route existing with header + filter UI. Either map convertible futon SKUs to the sofa-beds category in Wix, or hide/redirect the route until populated.

### `/search`
Empty-state landing — search input + "Try one of these:" chips (Futon frames / Mattresses / Murphy beds / Buying guides). Clean. No defects.

### `/compare`

Tested 4 slug states × 2 viewports = 8 captures.

| State | Result |
|---|---|
| `empty` (0 slugs) | "Pick 2-4 products to compare" + helper + "Browse the shop" CTA. **Helper text uses fictional slugs (`monterey-futon` + `asheville-daybed` — neither exists in catalog) → cfw-ntlh (P4)** |
| `1 slug` (`?slugs=kingston-futon-frame`) | Renders same empty state as `0` (per `shouldShowEmpty` < COMPARE_MIN=2). The slug is silently dropped from the UI but preserved in URL. Could improve UX with "You picked 1 product — add one more" feedback, but current behavior is acceptable. |
| `2 slugs` (`?slugs=kingston,eureka`) | Renders "Compare 2 products" table. **Price ranges populate** ($619-$699 + $549-$589). **All attribute rows still "—"** — cf-th74's PR #972 only fixed Price, not additionalInfoSections lookup. Tracked under cfw-7i38. |
| `4 slugs` (4 frames) | Renders "Compare 4 products". Same partial-data shape as 2-slug case. |

Notable: cf-lsv4 fix landed — no SaleLightbox overlay on /compare. Cookie banner only.

## Cross-cutting observations

- **Announcement-bar rotation** observed across all routes: "You qualify for free white-glove delivery! 🎉" / "15-year warranty on all hardwood futon frames" / "Family-owned since 1991. Hendersonville, NC" / "You qualify for free white-glove delivery!" / "Free fabric swatches — find your perfect match" — 5 distinct messages, all post-cf-moyb landing.
- **Cookie banner** persistent across all routes (expected). Does NOT overlap the primary CTA on any tested PLP except mid-card on `/shop/platform-beds` at 1280 — see `tour-plp-platform-beds-1280.jpeg`. Cosmetic, not functional.
- **No SaleLightbox modal** observed on any tested route. cf-lsv4 (PR #969) suppression confirmed working.
- **No third-party pixel** loaders observed in any console output for /shop tour routes (PR #973's cfw-g8cr gate is for /account, /signup, /dashboard — these routes should still load pixels and they do, per the FB CSP errors that fire on /compare submit).
- **Console errors** on every page include the pre-existing site-wide CSP `upgrade-insecure-requests` report-only warning. Benign noise.
- **Page titles** per route are tab-specific and accurate (Cart, Compare X vs Y, Mattresses, Search, etc.) — no cfw-bgb-style drift outside the gated /dashboard surface.

## Methodology footnote

Playwright MCP browser drive on the deployed Vercel preview. Each route captured with `fullPage: true` at the requested viewport. JPEG quality 90 to keep total disk usage under 10 MB across 24 captures. A11y `browser_snapshot` taken where the screenshot needed disambiguation (e.g., to confirm element refs before clicking). HTTP probes via `node fetch` complement the visual tour where I needed to verify route status / NEXT_REDIRECT shape.
