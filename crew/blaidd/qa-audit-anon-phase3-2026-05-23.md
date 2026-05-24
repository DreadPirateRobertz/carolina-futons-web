# Audit phase-3 — footer sweep + secondary routes + theme toggle + /wishlist anon

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-23
**Continuation of:** phase-1 (0212bee), phase-2 (0bc0a79)
**Dispatched by:** melania "Continue audit." after dup-closing cfw-qa0i as cfw-j064 sibling

## TL;DR

**1 more bead filed.** Cumulative this audit session: 6 beads (2 P1, 4 P3), of which cfw-qa0i closed as dup of cfw-j064 (morgott prior).

| Severity | Bead | Title |
|---|---|---|
| P3 | [cfw-7y4m](#cfw-7y4m) | `/wishlist` + PdpWishlistButton redirect with `?return_to=` but AccountSignIn only reads `?next=` — wishlist deeplink lost after sign-in |

## Cumulative audit-session bead list

| Bead | P | Status | Title |
|---|---|---|---|
| cfw-5kdt | P1 | bundled with opal #976.3 | Malformed-email sign-in returns 502 |
| cfw-qa0i | P1 | closed as dup of cfw-j064 | Cart thumbnails STILL blank post-PR #986 (wix:image:// URI) |
| cfw-6qw9 | P3 | open | Cookie banner "Manage preferences" → /privacy instead of consent modal |
| cfw-vexc | P3 | open | Multiple mobile tap targets <44px |
| cfw-bulp | P3 | open | CartDrawer "Subtotal" label twice |
| cfw-7y4m | P3 | open (NEW phase-3) | wishlist deeplink lost: ?return_to= vs ?next= mismatch |

## Phase-3 what was clicked

| Surface | Action | Result | Status |
|---|---|---|---|
| Footer | HEAD-check all 16 internal links | All 200 (shop categories + Shipping/Returns/Warranty/Our Story/Visit Us/Press/Blog/Contact/Privacy/Terms/Accessibility) | ✓ working |
| Footer | 4 social external links (FB/IG/TikTok/Pinterest) | DOM links present; not HEAD-checked (external) | ✓ working |
| /wishlist anon | Visit | Renders briefly, then JS redirects to `/account?return_to=/wishlist` | ⚠ **cfw-7y4m** (wrong query-param convention) |
| /wishlist-share | Visit | 404 | likely planned route — not blocking |
| /financing | Visit | 404 | already cfw-hptj |
| /care | Visit | 308 → /warranty | ✓ working (next.config redirect) |
| /sustainability, /design-a-room, /style-quiz, /futon-sommelier, /community-gallery, /spring-sale, /blog, /guides | Visit | All 200 | ✓ working |
| Header theme toggle | Click twice | `<html>` gets `dark` class; persisted in localStorage as `cf-theme` | ✓ working |

## Detail — cfw-7y4m

Anonymous user visits `/wishlist` → server redirects to `/account?return_to=/wishlist`. But `src/app/account/page.tsx:23-26` reads ONLY `searchParams.next` — the `return_to` param is ignored. After sign-in, `safeNext(undefined)` falls through to `/dashboard`. The user loses their wishlist destination.

Two callers (`/wishlist` page + `PdpWishlistButton`) use `?return_to=`; AccountPage reads `?next=`. Mismatch.

Fix in bead: extend AccountPage to read both params (prefer `next`, fall back to `return_to`), OR rename the wishlist redirect to use `next`. Either way, safeNext already handles open-redirect protection.

## Observations not filed

- **Theme toggle persistence works correctly** — uses `cf-theme` localStorage key (not the default `theme` key I initially checked). False alarm during audit; verified working.
- **`/wishlist-share` is 404** — looks like the planned share-by-link feature (matches the cfw-vni bead I saw earlier in the deferred queue). Not a regression, but worth confirming with melania whether to file or note as expected-not-yet-built.
- **Mobile hamburger exposes Blog + Contact** that desktop secondary nav does NOT (information-architecture inconsistency from phase-2; still flagged, still not filed).
- **Mega-nav buttons lack `aria-haspopup="menu"`** (from phase-2; still flagged, still not filed).

## Phase-3 cumulative methodology footnote

Footer probe via `node fetch HEAD` against every `<a href="…">` in the rendered `<footer>`. Secondary routes batch-probed via `node --input-type=module` script. Theme toggle verified via Playwright `browser_evaluate` reading `document.documentElement.className` + every `localStorage` key. /wishlist anon redirect mechanism confirmed via cross-grep of `return_to` literal in source. Total session: 6 beads, ~15 PNG screenshots saved at `/Users/hal/gt/cfutons/crew/blaidd/qa-click-*.png` and `/Users/hal/gt/cfutons/crew/blaidd/qa-cmp-*.png`.

Authenticated tour STILL blocked on cfw-fpnu PR #976.3. Re-probed at audit start of each phase — still 502.
