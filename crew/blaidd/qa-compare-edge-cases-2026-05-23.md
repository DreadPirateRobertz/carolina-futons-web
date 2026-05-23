# Compare page edge cases — Stilgar queue-load mandate

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-23
**Dispatched by:** cfutons/crew/melania (forwarding Stilgar queue-load directive)
**Site under test:** https://carolina-futons-web.vercel.app (post PR #983 cf-o0wt, post PR #989 cf-gq2l)
**Method:** Playwright MCP browser drive + `browser_evaluate` for DOM/localStorage inspection + per-state screenshots.

## TL;DR

11 states / interactions exercised. **3 new beads filed, 1 prior bead closed:**

| Severity | Bead | Status | Title |
|---|---|---|---|
| P3 | [cfw-csme](#cfw-csme) | NEW | Mesa+Albany Price column shows "—" instead of "Call for current pricing" |
| P4 | [cfw-tvqa](#cfw-tvqa) | NEW | `?slugs=albany,albany` repeats column instead of dedupe |
| P4 | [cfw-enfp](#cfw-enfp) | NEW | `?slugs=valid,invalid` title says "Compare X" but body shows "couldn't find those products" |
| — | cfw-uavy | **CLOSED** | cf-o0wt PR #983 horizontal-scroll affordance verified on 360 with 4 products |

## State / interaction matrix

| # | State | Desktop 1280 | Mobile 390 | 360 | Observation |
|---|---|---|---|---|---|
| 1 | `/compare` (empty) | ✓ | ✓ | ✓ (prior tour) | "Pick 2-4 products" + "Browse the shop" CTA — clean |
| 2 | `?slugs=albany-futon-frame` (1) | ✓ (prior tour) | ✓ | ✓ | Empty state — slug silently dropped (per `shouldShowEmpty < 2`); URL preserved. UX-acceptable. |
| 3 | `?slugs=albany,eureka` (2) | ✓ (prior tour) | ✓ | ✓ | Table renders. Price ranges populate (cf-th74 PR #972). Attribute rows still "—" (cfw-7i38 scope). |
| 4 | `?slugs=albany,eureka,kingston` (3) | `qa-cmp-3-1280.png` | `qa-cmp-3-390.png` | n/a | 3-column table renders cleanly. Prices populate for all 3. |
| 5 | `?slugs=albany,eureka,kingston,autumn` (4) | ✓ (prior tour) | ✓ | ✓ | 4-column max scaling renders cleanly. |
| 6 | `?slugs=albany,nonexistent-frame` (invalid mix) | `qa-cmp-invalid-1280.png` | `qa-cmp-invalid-390.png` | n/a | Body in empty state; title misleadingly says "Compare Albany Futon Frame" — **cfw-enfp** |
| 7 | `?slugs=albany,albany` (repeated) | `qa-cmp-repeated-1280.png` | n/a | n/a | Renders 2-column "Compare 2 products" with duplicate Albany columns — **cfw-tvqa** |
| 8 | `?slugs=mesa-5000-mattress,albany` (in-store-only + normal) | `qa-cmp-mix-1280.png` | `qa-cmp-mix-390.png` | n/a | Renders cleanly; Mesa Price = "—" should be "Call for current pricing" — **cfw-csme** |
| 9 | Mobile horizontal-scroll affordance (cf-o0wt verify) | n/a | n/a | `qa-cmp-cf-o0wt-affordance-360.png` | ✅ Right-edge gradient mask + partial 2nd column visible — affordance present. **cfw-uavy closed.** |
| 10 | Remove-link behavior + URL persistence | inspected | n/a | n/a | Each Remove anchor `href="/compare?slugs={remaining}"`. Navigation = server-rendered new state. Back button restores prior set. Clean. |
| 11 | PLP add-to-compare flow | inspected | n/a | n/a | Button toggles `aria-pressed`. localStorage `cf-compare-slugs` syncs. CompareBar appears with `data-enough-to-compare` flag flipping at 2+. CompareBar CTA href matches localStorage. Duplicate-card buttons on the same slug share state correctly. |

All screenshots saved at `/Users/hal/gt/cfutons/crew/blaidd/qa-cmp-*.png` (local only — not committed).

## Findings detail

### cfw-csme (P3) — Mesa Price column "—" should be "Call for current pricing"

`/compare?slugs=mesa-5000-mattress,albany-futon-frame` Price row:
- Mesa 5000: `—`
- Albany: `$489 – $569`

The "—" is ambiguous next to a real range — user may think Mesa is free / oos / data-broken instead of understanding "in-store only, call for pricing." PDP already surfaces "Call for current pricing" via cf-qyaf + cf-gq2l. /compare should match.

Fix: in `getCompareAttribute`'s Price branch, when `priceData.price <= $1` return `CALL_FOR_PRICE_TEXT` instead of "—". One-block change + a unit test covering the in-store-only-vs-real-priced compare case.

### cfw-tvqa (P4) — Repeated slug renders duplicate columns

`/compare?slugs=albany-futon-frame,albany-futon-frame` renders a 2-column "Compare 2 products" table with both columns showing Albany. Title literally says "Compare Albany Futon Frame vs Albany Futon Frame — Carolina Futons."

`parseCompareSlugs` in `src/lib/product/compare.ts` splits + trims + filters empty but does NOT dedupe. Fix: dedupe via `Set` before the `.slice(0, COMPARE_MAX)`. Preserves first-occurrence ordering.

### cfw-enfp (P4) — Invalid-slug mix: title vs body mismatch

`/compare?slugs=albany-futon-frame,nonexistent-frame`:
- Title: "Compare Albany Futon Frame — Carolina Futons" (built from the 1 product that resolved)
- Body: empty state, "We couldn't find those products. Try picking different ones from the shop."

Inconsistent — the title implies Albany was found, the body implies nothing was. Fix options: (1) change body copy to "We found {N} of your {K} picks ({Albany Futon Frame}). Add at least 1 more to compare." or (2) drop the per-product title in empty-state and fall back to "Compare — Carolina Futons." Recommend (1) — more informative.

## What's working well

- **cf-o0wt scroll affordance** — right-edge gradient on 360 mobile makes side-by-side comparison discoverable. Verified working with 4-product compare.
- **Remove-link** — pure-anchor server-rendered new state. Back button works. No JS state hidden away from URL.
- **PLP add-to-compare** — clean toggle pattern. localStorage syncs with `cf-compare-slugs`. CompareBar surfaces with `data-enough-to-compare` flag. CompareBar CTA href matches the localStorage set.
- **Duplicate buttons across surfaces** (e.g. Editor's Picks Kingston + grid Kingston) correctly share toggle state because they're keyed on slug.
- **3-product and 4-product tables** scale cleanly desktop. 4-product at 360 needs scroll — cf-o0wt affordance covers it.
- **PR #989 cf-gq2l** — confirmed in-store-only short-circuit working: `/compare` mix scenario routes Mesa correctly (table renders, no broken-ATC anti-pattern in CompareTable since /compare doesn't expose ATC at all).

## Did NOT verify

- Edge case: clicking add-to-compare past the 4-slot cap. I confirmed FIFO-like eviction happens (Kingston dropped when reaching capacity) but didn't fully isolate the eviction policy. Worth a dedicated test if Stilgar wants a cap-enforcement spec — file separately.
- Visual diff on /compare PDP-link click-through (clicking a column title should navigate to that product's PDP). Not part of this mandate.
- Compare-bar persistence across hard navigations / new tabs. localStorage-backed, should survive — not explicitly verified.

## Methodology footnote

`browser_navigate` to each state, `browser_resize` for viewports, `browser_take_screenshot fullPage: true, type: "jpeg"` for captures. Interactions via `browser_evaluate` running JS in the page context to read DOM attributes, localStorage values, and the CompareBar's `data-enough-to-compare` data-attribute without needing to brittlely click specific buttons. Remove-link behavior verified via DOM scrape of `[data-slot="compare-remove"]` `href` attributes.
