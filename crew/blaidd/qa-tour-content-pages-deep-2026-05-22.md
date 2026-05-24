# QA Tour — /visit, /financing, /warranty, /care, /sustainability + /about hotspot diagnosis

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-22
**Dispatched by:** cfutons/crew/melania (unwritten content-pages depth-pass slice)
**Site under test:** https://carolina-futons-web.vercel.app (Vercel preview, main, post-cfw-o45 + post-PR #970)
**Method:** Playwright MCP browser drive (viewport matrix) + HTTP probe + source audit.

## TL;DR

Six pages toured. Two new content-surface beads filed. One diagnostic confirmed on the /about ShopTheRoom hotspot dropout (from prior matrix tour).

| Path | Status | Finding |
|---|---|---|
| `/visit` | 200 ✓ | Clean. SiteContent-keyed, LocalBusiness JSON-LD. No new bead. |
| `/financing` | **404** | No page exists; TrustBar advertises "0% APR Financing" — `cfw-hptj` (P3) |
| `/warranty` | 200 | h1 "15-year warranty" reinforces cf-moyb canonical inconsistency; tracked under cfw-7i38 (no new bead) |
| `/care` | 308 → `/warranty` ✓ | True HTTP 308 via next.config (not RSC 200). Correct pattern. |
| `/sustainability` | 200 ✓ | Clean. JSON-LD, hero "Furniture that cares for the planet". No new bead. |
| `/about` "pieces in this story" | confirmed broken | 2/3 hotspots render — portofino doesn't exist in cfw catalog — `cfw-54au` (P3) |

## Findings

### cfw-hptj — `/financing` 404 vs TrustBar "0% APR Financing"  *(P3)*

`src/components/site/TrustBar.tsx:15` advertises:

```ts
{ icon: "💰", label: "0% APR Financing" },
```

…on the homepage TrustBar (a global trust-signal strip). But `/financing` returns 404. The Wix legacy site also has no `/financing` equivalent (verified `/financing`, `/finance`, `/payment`, `/affirm`, `/klarna`, `/pay-over-time` — all 404 on www.carolinafutons.com). This is not a missing-redirect — it's a **missing-page** in a benefit the marketing copy claims.

A buyer clicking around for financing terms (APR range, eligibility, partner) has nowhere to land. The trust claim is either overstated (mislead) or there's a benefit the buyer can't access pre-purchase.

Bonus side-finding: the 404 page itself renders the generic homepage `<title>` ("Carolina Futons — American-made futons, Murphy beds, and mattresses") instead of "Page not found — Carolina Futons". Same defect class as cfw-bgb (dashboard tabs share homepage title). Noted but not separately filed pending Stilgar's broader title-template direction.

### cfw-54au — `/about` ShopTheRoom drops portofino  *(P3)*

`src/components/site/ShopTheRoom.tsx:134` defines `ABOUT_HOTSPOT_CONFIGS` with three product slugs:

```ts
{ id: "charleston", productSlug: "charleston-platform-bed" },  // 200
{ id: "nutmeg",     productSlug: "nutmeg-platform-bed" },      // 200
{ id: "portofino",  productSlug: "portofino" },                // 404 — dropped silently
```

`resolveHotspots` (line 69) calls `console.error("dropping hotspot…")` on null returns from `getProductBySlug`. So /about "The pieces in this story" renders only **2 of 3** hotspots / dots — diagnosed from the cf-content-pages tour's "two dots" observation.

Portofino exists on the live Wix site at `/product-page/portofino` but isn't carried into cfw at that slug (or any slug variant — `portofino-futon-frame` also 404s). Either Portofino wasn't migrated, or it's under an unknown cfw slug. Fix: re-attach to a real cfw slug, OR add Portofino to the cfw catalog, OR replace the hotspot with another frame. Secondary: tighten `resolveHotspots` to `logError` so future drops page Sentry instead of silent degradation.

## What looked clean

### `/visit`
- SiteContent-keyed copy (`visit.*` namespace) — Brenda can edit hours/copy via Wix Editor without a deploy
- LocalBusiness JSON-LD via `buildLocalBusinessSchema`
- Hero CabinHero illustration + h1 "Visit Us"
- BUSINESS const provides address, phone, email, hours fallbacks
- Mobile (390) and desktop (1280) both render cleanly. No overflow.

### `/sustainability`
- 474 LOC — most substantial of the content pages
- Hero "Furniture that cares for the planet" + structured sections
- JSON-LD inherited from layout
- Renders cleanly at 1280 and 390

### `/care`
- next.config redirect → /warranty (HTTP 308, true edge-evaluated redirect — not the RSC anti-pattern in cfw-y17d)
- Correct shape

### `/warranty`
- 199 LOC page with full warranty FAQ structure (5 Q&As, "Filing a claim" section, BUSINESS.warrantyYears references)
- One concern: the entire page content asserts "15-year warranty covers all futon frames" — directly contradicts Stilgar's cf-moyb decision that warranties **vary per product**. This page will need a rewrite once cfw-7i38 resolves with the canonical per-manufacturer mapping. Not a new bead — already in cfw-7i38's sweep scope.

## Viewport matrix

Screenshots saved at `/Users/hal/gt/cfutons/crew/blaidd/`:

| Page | 390 (mobile) | 1280 (desktop) |
|---|---|---|
| `/visit` | `visit-390.png` | `visit-1280.png` |
| `/warranty` | `warranty-390.png` | `warranty-1280.png` |
| `/sustainability` | `sustainability-390.png` | `sustainability-1280.png` |
| `/financing` (404) | — | `financing-1280-404.png` |

(Skipped 360 / 1920 captures this slice — 1280 + 390 caught the relevant layout signals.)

## Other observations

- Announcement bar message rotation observed: "Assembly included with every delivery", "10-year warranty on all hardwood futon frames" (cf-moyb defect), "Family-owned since 1991. Hendersonville, NC", "Free fabric swatches — find your perfect match". Four distinct messages cycling.
- Cookie banner sometimes covers the upper FAQ items on `/warranty` at 1280 — see `warranty-1280.png`. Probably normal for any page with the banner active, but worth noting that the FAQ "What the warranty covers" section is partially hidden.
- Each page reviewed has clean per-page `<title>` and metadata — no cfw-bgb-style title drift on this slice (the 404 page is the exception).
- No console errors specific to the content this session — same pre-existing site-wide CSP `upgrade-insecure-requests` noise as before.

## Methodology footnote

Playwright MCP browser drive: `browser_navigate`, `browser_resize`, `browser_take_screenshot fullPage`. HTTP probes via `node fetch` with `redirect: "manual"`. Source audit on `src/app/{visit,warranty,sustainability,about}/page.tsx`, `src/components/site/{ShopTheRoom,TrustBar}.tsx`, `next.config.ts` redirects block. /financing hotspot-equivalent search on the Wix sitemap to confirm it's not a migration drift.
