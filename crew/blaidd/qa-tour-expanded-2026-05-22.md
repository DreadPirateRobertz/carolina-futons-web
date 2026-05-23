# Expanded full-site tour — 13 routes × 4 viewports = 52 captures

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-22
**Dispatched by:** cfutons/crew/miquella (Stilgar directive escalation)
**Site under test:** https://carolina-futons-web.vercel.app (Vercel preview, main, post-PR #980)
**Method:** Playwright MCP — `browser_navigate` + `browser_resize` + `browser_take_screenshot fullPage`.
**Viewports:** **4 each** — desktop 1280×800 + 1920×1080, mobile 390×844 + 360×800.

## TL;DR

52 captures across 13 page states. **One new defect** surfaced exclusively at the narrow-mobile (360/390) viewport that the prior 1280-only tour missed:

| Severity | Bead | Title |
|---|---|---|
| P3 | [cfw-uavy](#cfw-uavy) | **/compare table cuts off columns on 360/390 — no swipe affordance** (NEW from expanded matrix) |

All other findings re-confirm prior beads:

| Severity | Bead | Status |
|---|---|---|
| P1 | cfw-k83f | reconfirmed — futon-frames PLP 16-of-22 thumbnails blank (all viewports — Wix data) |
| P2 | cfw-lygi | reconfirmed — /shop/sofa-beds 0 products (all viewports) |
| P4 | cfw-ntlh | reconfirmed — /compare empty-state helper fictional slugs (all viewports) |
| P2 | cfw-gpde | reconfirmed — homepage "What customers say" empty (all viewports) |
| P3 | cfw-54au | reconfirmed — /about ShopTheRoom 2 of 3 hotspots |

cf-moyb + cf-lsv4 fixes verified live across all viewports.

## Screenshot manifest (52)

All saved at `/Users/hal/gt/cfutons/crew/blaidd/qa-tour-{route}-{viewport}.png`. Local only — not committed (PNG total ~150 MB; uploading would force a full Vercel build per cf-ukc6 and adds nothing to the repo's value).

| Route / State | 360 | 390 | 1280 | 1920 |
|---|---|---|---|---|
| `/` (home) | ✓ | ✓ | ✓ | ✓ |
| `/shop` (hub) | ✓ | ✓ | ✓ | ✓ |
| `/shop/futon-frames` | ✓ | ✓ | ✓ | ✓ |
| `/shop/murphy-cabinet-beds` | ✓ | ✓ | ✓ | ✓ |
| `/shop/mattresses` | ✓ | ✓ | ✓ | ✓ |
| `/shop/platform-beds` | ✓ | ✓ | ✓ | ✓ |
| `/shop/sofa-beds` | ✓ | ✓ | ✓ | ✓ |
| `/search` (empty) | ✓ | ✓ | ✓ | ✓ |
| `/search?q=kingston` | ✓ | ✓ | ✓ | ✓ |
| `/compare` (0 slugs) | ✓ | ✓ | ✓ | ✓ |
| `/compare?slugs=kingston-futon-frame` (1) | ✓ | ✓ | ✓ | ✓ |
| `/compare?slugs=…,eureka` (2) | ✓ | ✓ | ✓ | ✓ |
| `/compare?slugs=…,albany,autumn` (4) | ✓ | ✓ | ✓ | ✓ |

13 routes × 4 viewports = 52 ✓ verified via `ls qa-tour-*.png | wc -l`.

## Findings — what changed vs the 2-viewport tour

### NEW: cfw-uavy — /compare cut-off columns on 360/390

**Found only because of the 360/390 captures.** The CompareTable container uses `overflow-x-auto` + `min-w-[640px]`. At 360 wide:
- 2-product compare: **only the Kingston column visible** at first paint; Eureka column off-screen right
- 4-product compare: Kingston visible, edge sliver of Eureka, Albany + Autumn fully clipped

No gradient / arrow / "swipe right →" indicator — user could think the second slug failed to resolve. Inverts the side-by-side contract.

Same shape on 390 (slightly less clipping but still ≥1 column off-screen for the 4-product case).

Filed cfw-uavy (P3). Three fix options in the bead: gradient affordance (cheapest), sticky-first-column hybrid, or full mobile-stacked layout.

### `/search?q=kingston` — clean
- "1 result for 'kingston'" + filter tabs ("All / Products (1) / Pages (0) / Articles (0)") + a Kingston Futon Frame card with thumbnail + price + "Quick view" button. Mobile single-column. No defects.

### `/shop/futon-frames` — same 16-of-22-blank-thumbnails defect at all 4 viewports

The thumbnails are missing irrespective of viewport — confirms the cfw-k83f hypothesis #1 (Wix-side `media.mainMedia.image.url` empty for those 16 SKUs, not a responsive-rendering bug).

### Other PLPs and the rest

- `/shop/murphy-cabinet-beds`, `/shop/mattresses`, `/shop/platform-beds`: all thumbnails present at every viewport; layouts reflow cleanly down to 360.
- `/shop/sofa-beds`: 0-products empty state at all viewports — cfw-lygi standing.
- `/`, `/shop`, `/search` (both states), `/compare` (all states): visually clean except for cfw-uavy at narrow mobile.

## Cross-cutting (viewport-spanning) confirmations

- Announcement bar rotation works at all viewports.
- Cookie banner persistent at all viewports (expected). Doesn't cover primary CTAs except mid-card on platform-beds 1280 (cosmetic).
- SaleLightbox absent on every captured route (cf-lsv4 fix verified across viewports).
- Per-route `<title>` is route-specific (no cfw-bgb-style drift on these routes).
- Header collapses to hamburger on 390 / 360 — no horizontal scroll observed on the chrome.
- `/compare` desktop (1280/1920) renders cleanly.

## What I did NOT find

- No new layout breakage at 1920 vs 1280 (max-width containers cap content width; sides go to background).
- No console errors specific to any single viewport beyond the pre-existing site-wide CSP `upgrade-insecure-requests` report-only warning.
- No new copy/positioning defects on home / shop / PLPs other than the already-known cfw-k83f thumbnails.

## Methodology footnote

Playwright MCP browser drive. Each viewport set via `browser_resize`; each capture via `browser_take_screenshot` with `fullPage: true`, `type: "png"`. Screenshots saved at `/Users/hal/gt/cfutons/crew/blaidd/qa-tour-*.png` (52 files total, confirmed via `ls | wc -l`). Each route fully toured at all 4 viewports before moving to the next route (minimizes navigation overhead). Cleanup: browser closed after final capture; worktree-only edit of this report — no PNG commits.

Total session impact: one Vercel build (this report push). Single push per cf-ukc6.
