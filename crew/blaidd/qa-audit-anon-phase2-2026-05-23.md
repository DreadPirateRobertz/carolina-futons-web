# Audit phase-2 — header chrome + mega-nav + cart drawer + mobile hamburger

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-23
**Continuation of:** crew/blaidd/qa-audit-anon-account-2026-05-23.md (phase-1 push 0212bee)
**Dispatched by:** melania "continue audit, file more sibs as found" (after bundling cfw-5kdt into opal's #976.3)

## TL;DR

**2 more beads filed** — including a critical regression of the cf-csxt fix that landed in PR #986.

| Severity | Bead | Title |
|---|---|---|
| **P1** | [cfw-qa0i](#cfw-qa0i) | **Cart thumbnails STILL blank post-PR #986 — Wix returns `wix:image://` URI, needs CDN-URL conversion** |
| P3 | [cfw-bulp](#cfw-bulp) | CartDrawer footer renders "Subtotal" label twice — second instance should be "Estimated total" |

**Cumulative across both phases:** 5 beads, 2 P1, 3 P3.

## What was clicked

| Surface | Action | Result | Status |
|---|---|---|---|
| Homepage header | Click "Futon Frames" mega-nav trigger | Dropdown opens with All / Style Quiz / Buying Guide / Design a Room | ✓ working |
| Homepage header | Click cart icon | CartDrawer slides in from right | ⚠ working, BUT thumbnails blank ([cfw-qa0i](#cfw-qa0i)) AND Subtotal label duplicated ([cfw-bulp](#cfw-bulp)) |
| Homepage header (390) | Tap hamburger | Mobile drawer opens with categories + secondary nav (Design a Room / Guides / Reviews / Blog / About / Visit Us / Contact) | ✓ working |
| CartDrawer | Inspect line items | Both have blank gray-square thumbnails | ❌ **cfw-qa0i P1** |
| CartDrawer | Inspect footer | "Subtotal $1,541" label appears twice | ❌ **cfw-bulp P3** |
| CartDrawer | Click "Close cart" | Drawer closes | ✓ working |
| Mobile header | `aria-hidden="true"` on hamburger | Transient — only during modal-open focus-trap state | ✓ a11y correct |

## Defects detail

### cfw-qa0i (P1) — Cart thumbnails STILL blank post-PR #986

PR #986 (cf-csxt fix) updated `wixCartToLines` to read `li.image` as a string instead of `{ url: string }`. But the string Wix returns is an INTERNAL URI:

```json
{
  "imageUrl": "wix:image://v1/ed8a72_d5bb82bc5fe043259d807898f2e126c0~mv2.jpg/ed8a72_d5bb82bc5fe043259d807898f2e126c0~mv2.jpg#originWidth=3000&originHeight=2000"
}
```

`<img src="wix:image://...">` → browser can't resolve protocol → blank gray square in CartDrawer + /cart page.

PR #986's regression: assumed Cart API + Order API surface `li.image` the same way. Order returns a CDN URL directly; Cart returns the wix-internal URI. Fix needs `wixImageUrl()` conversion at the mapper layer.

cf-csxt (parent) should be reopened — the visual bug godfrey originally reported persists.

### cfw-bulp (P3) — CartDrawer "Subtotal" label duplicated

CartDrawer footer:
```
Have a promo code?
Subtotal       $1,541.00
Subtotal       $1,541.00     ← duplicate
Shipping and taxes calculated at checkout.
[Go to checkout]
```

DOM scrape confirms 2 `<span>` instances of "Subtotal" in adjacent `<dt>` rows. /cart page renders the same totals correctly with "Subtotal" + "Estimated total" — CartDrawer is missing the "Estimated total" label.

Probably a copy-paste mistake in `src/components/cart/CartDrawer.tsx` footer. Should match the `src/app/cart/page.tsx:163-176` pattern.

## What was clicked clean (no new bead)

- All 6 mega-nav triggers (Futon Frames / Murphy Cabinet Beds / Platform Beds / Mattresses / Sale) have proper `aria-expanded` state + open dropdown content
- All header chrome links resolve to expected routes (Account → /account, Wishlist → /wishlist, Search → /search, Browse → /shop)
- Mobile hamburger drawer opens with full nav (categories + secondary nav including Blog + Contact)
- Cookie banner Accept/Reject/Manage prefs all trigger (Manage prefs misbehavior is cfw-6qw9 from phase-1)
- CartDrawer Close button works

## Observation — not filed as bead

- Mobile hamburger nav exposes BLOG + CONTACT entries that the desktop secondary nav (Design a Room / Guides / Reviews / About / Visit Us) does NOT. Mild inconsistency. Could be intentional information architecture; could be drift. Worth Stilgar's input — not filing speculatively.
- Mega-nav triggers don't carry `aria-haspopup` attribute (they have `aria-expanded` only). WAI-ARIA recommends `aria-haspopup="menu"` for menu-triggering buttons so screen readers announce the popup nature. Marginal a11y improvement; not filing as a bead unless miquella prioritizes — flagging here for awareness.

## Methodology footnote

`browser_navigate` + `browser_resize` + `browser_take_screenshot` + `browser_evaluate` for DOM/localStorage inspection. Cart drawer line items inspected via `localStorage.getItem('cf-cart-state-v1')` to capture the raw `imageUrl` field — that's where the `wix:image://` URI was visible, which was the smoking gun for cfw-qa0i. CartDrawer "Subtotal" duplication confirmed via JS DOM query of all `Subtotal`-text elements.

10 PNG screenshots saved at `/Users/hal/gt/cfutons/crew/blaidd/qa-click-*.png`.
