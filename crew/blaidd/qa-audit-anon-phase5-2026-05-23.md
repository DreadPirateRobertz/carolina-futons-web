# Audit phase-5 — PWA + skip-link + /search + PDP SEO + tracker scope check

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-23
**Continuation of:** phases 1-4 (0212bee, 0bc0a79, a36336d, 8897ff7)
**Dispatched by:** melania "Continue audit. 8-bead session output is phenomenal." after routing P1+P2 to jasper+obsidian

## TL;DR

**0 new beads — broad sweep through remaining surfaces came back clean.** Cumulative session bead total remains **8 (3 P1, 1 P2, 4 P3)**.

## Phase-5 surfaces verified clean

| Surface | Test | Result |
|---|---|---|
| Tracker scope | Fresh-profile load: which third-party trackers fire | Only Meta Pixel fires (cfw-vma9). TikTok (`ttq`) and Pinterest (`pintrk`) are undefined in window — env vars unset in prod. Bead scope confirmed correct. |
| Google Consent Mode v2 | `_ga` cookie pre-consent | NOT set. gtag honors `gtag('consent','default',{denied})` — Google side is correct, only Meta is broken. |
| PWA Install banner | DOM presence, click handler | `data-slot="pwa-install-banner"` renders only when `beforeinstallprompt` event captured. Install button calls `deferredPrompt.prompt()` (native browser dialog). Headless Playwright can't show the dialog — expected. Banner Dismiss writes `cf-pwa-install-dismissed-at` localStorage with 30-day suppression. |
| Skip-to-content link | First focusable element + target | `<a href="#main">Skip to main content</a>` is the first focusable on every page. Target `<main id="main">` exists. WCAG 2.4.1 satisfied. |
| /search?q=kingston | Query → results | 1 Kingston card returned, $619 price, Quick view available. |
| /search edge cases | Empty + no-result queries | `q=""` → empty state (no false "no results"); `q=xyzzz123` → "no results" message; `q=sofa` → "no results" (synonym matching gap — not a regression, just a UX note); `q=mattress` → 4 cards; `q=futon` → 12 cards. |
| PDP SSR + SEO | Bare-fetch `/products/{slug}` with Googlebot UA | All return HTTP 200 with product-specific `<title>`, OpenGraph `og:title`, AND JSON-LD `@type: Product` schema. Three slugs spot-checked: kingston-futon-frame, sedona-futon-frame, mesa-5000-mattress. SEO healthy. |
| PDP variant picker | Swatch + radio button presence on Kingston | 9 swatch elements (Size: Full, Finish: Cherry default), Add to cart button enabled. No SSR-blank PDP regression observed. |

## Sidebar discovery (not a defect)

The route `/p/{slug}` (singular) returns 404 — only `/products/{slug}` (plural) and `/shop/{slug}` resolve. `/product/{slug}` 308-redirects to `/products/{slug}`. This is intentional (one canonical PDP route). I briefly thought I had found a P0 SEO regression when fetching `/p/...` returned 404 with the homepage shell; the homepage-shell fallback IS the 404 page (no helpful "Page not found" body, no search box). Minor UX polish but not user-facing unless someone deeplinks `/p/`.

## Carry-over observations awaiting prioritization

- /wishlist-share 404 (planned feature per cfw-vni?)
- Mobile hamburger exposes Blog + Contact that desktop secondary nav doesn't (IA inconsistency)
- Mega-nav buttons lack `aria-haspopup="menu"` (a11y polish)
- /cart Remove aria-label "Remove X" vs CartDrawer "Remove X from cart" (minor a11y inconsistency)
- /search no-synonym matching (e.g., "sofa" returns 0 results despite futons doubling as sofas — product team call)
- 404 page reuses generic homepage shell title; could be improved

Authenticated dashboard tour STILL blocked on cfw-fpnu PR #976.3.

## Cumulative session (5 phases)

**8 beads filed | 6 still open** (cfw-qa0i dup-closed, cfw-5kdt bundled w/ opal #976.3):

| Bead | P | Status |
|---|---|---|
| cfw-vma9 | **P1** | open — jasper assigned (privacy/GDPR) |
| cfw-5kdt | P1 | bundled w/ opal #976.3 |
| cfw-qa0i | P1 | dup of cfw-j064 |
| cfw-bfkm | **P2** | open — obsidian assigned (modal trap) |
| cfw-7y4m | P3 | open |
| cfw-6qw9 | P3 | open |
| cfw-vexc | P3 | open |
| cfw-bulp | P3 | open |

I'm running out of high-signal anon surfaces. Will continue more deeply on auth surfaces the moment cfw-fpnu PR #976.3 unblocks.
