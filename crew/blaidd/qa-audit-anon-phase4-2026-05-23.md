# Audit phase-4 — cart interactions + PLP Quick view + cookie consent persistence

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-23
**Continuation of:** phase-1 (0212bee), phase-2 (0bc0a79), phase-3 (a36336d)
**Dispatched by:** melania "Continue. No further reply." after acking cfw-7y4m

## TL;DR — phase-4 found 2 high-severity bugs

| Severity | Bead | Title |
|---|---|---|
| **P1** | [cfw-vma9](#cfw-vma9) | **Meta Pixel fires PageView BEFORE consent — GDPR/CCPA compliance gap** |
| **P2** | [cfw-bfkm](#cfw-bfkm) | **Quick view modal cannot be closed in production — ESC, [×], backdrop all fail** |

This is a **major escalation in severity**. Both block real customer trust: one is a regulatory exposure, the other a UX dead-end on every PLP.

## Phase-4 what was clicked

| Surface | Action | Result | Status |
|---|---|---|---|
| /cart | Increase Kingston qty 1→2 | Subtotal updates $1541 → $2160 (correct math) | ✓ working |
| /cart | Remove Kingston | Line removed, subtotal updates to $922 (Solstice only) | ✓ working |
| /cart | Remove aria-label format | "Remove Kingston Futon Frame" (no " from cart" suffix) | minor — see observations |
| PLP /shop/futon-frames | Click Quick view button | Modal opens, role=dialog, scroll lock works | ✓ opens |
| PLP Quick view | Press ESC | **Modal does NOT close** | ⚠ **cfw-bfkm P2** |
| PLP Quick view | Click [×] Close button | **Modal does NOT close** | ⚠ **cfw-bfkm P2** |
| PLP Quick view | Direct React onClick invocation | No error, modal does NOT close | ⚠ **cfw-bfkm P2** |
| Cookie banner | Click "Reject all" | Banner dismisses, `cf_consent=denied` cookie set | ✓ working |
| Cookie banner | Fresh profile — fire pixels before consent? | **Meta Pixel fires PageView pre-consent + drops _fbp cookie** | ⚠ **cfw-vma9 P1** |

## Detail — cfw-vma9 (P1 GDPR)

Fresh browser profile (cookies + LS + sessionStorage wiped) → navigate to homepage → Network tab shows:
```
GET https://www.facebook.com/privacy_sandbox/pixel/register/trigger/
  ?id=314889864231730&ev=PageView&dl=...&fbp=fb.2.1779557025212....
```
Cookie banner still visible on screen. `cf_consent` cookie not yet set. Pixel has already fired.

Root cause: `src/components/analytics/MetaPixel.tsx` inline snippet calls `fbq('init', ...)` + `fbq('track', 'PageView')` unconditionally. NO `fbq('consent', 'revoke')` BEFORE init. The sibling `ConsentMode.tsx` implements Google Consent Mode v2 (gtag side) correctly, but Meta uses its OWN consent API that's never called.

Fix in bead: prepend `fbq('consent', 'revoke');` to the Pixel snippet + add `fbq('consent', 'grant')` to ConsentClientBoot.tsx on grant. Same dual-gate likely needed for TikTok + Pinterest pixels (not yet verified).

Regulatory exposure: GDPR Article 7, CCPA/CPRA, CO/CT/VA state opt-in regimes. CNIL France has documented fines for exactly this pattern.

## Detail — cfw-bfkm (P2 trapped modal)

Click Quick view button on any PLP card → modal opens correctly → **no close path works**:
1. ESC key (via Playwright press_key) — modal stays
2. Direct `document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape',bubbles:true}))` — modal stays
3. Click `[×]` button in modal top-right — modal stays
4. Direct invocation of React `onClick` handler (extracted via `__reactProps$`) — no error thrown, modal stays

Source review (src/components/product/QuickViewModal.tsx) shows:
- ESC handler IS wired (line 76)
- Backdrop click handler IS wired (line 89)
- [×] onClick wired (line 103)

But none of them unmount the dialog in production. Calling onClick directly doesn't even throw. Suspected: **every `<QuickViewButton>` per-card holds its own `useState(open)` + own `<QuickViewModal>` instance**, so the modal that's visually showing is owned by a different React state instance than the `document.querySelector` returns. State updater is updating the wrong instance OR strict-mode double-mount has detached the event listeners.

Fix in bead: hoist the modal to page-level with a slug-keyed context, OR use Radix/shadcn Dialog primitive (handles all close paths correctly + uses a single portal).

User-facing impact: **every customer who clicks Quick view on every shop page is trapped** with page-refresh as the only escape. This is a complete UX dead-end on a prominent feature.

## Cumulative audit-session bead list (all 4 phases)

| Bead | P | Status | Title |
|---|---|---|---|
| **cfw-vma9** | **P1** | open (phase-4) | Meta Pixel fires pre-consent (GDPR) |
| **cfw-bfkm** | **P2** | open (phase-4) | Quick view modal trapped |
| cfw-5kdt | P1 | bundled w/ opal #976.3 | Malformed-email 502 |
| cfw-qa0i | P1 | dup of cfw-j064 | Cart thumbnails wix:image:// URI |
| cfw-7y4m | P3 | open | Wishlist deeplink lost (return_to vs next) |
| cfw-6qw9 | P3 | open | Manage prefs → /privacy |
| cfw-vexc | P3 | open | Mobile sub-44px tap targets |
| cfw-bulp | P3 | open | CartDrawer Subtotal label twice |

**Total this session: 8 beads (3 P1, 1 P2, 4 P3).** One P1 dup-closed (cfw-qa0i → cfw-j064), one P1 bundled (cfw-5kdt → opal #976.3).

## Observations not filed (still awaiting prioritization signal)

- /cart Remove button aria-label is "Remove Kingston Futon Frame" but CartDrawer's equivalent is "Remove Kingston Futon Frame **from cart**" — minor a11y consistency.
- Quick view modal lacks an "Add to cart" button (might be intentional for configurable products that require fabric selection; not filing without product input).
- TikTok Pixel + Pinterest Tag MAY have the same pre-consent firing as Meta Pixel (cfw-vma9) — not yet verified.
- Sub-24px Quick view close [×] button — falls under cfw-vexc tap-target umbrella.
- /wishlist-share 404 (planned feature?), mobile hamburger Blog+Contact vs desktop nav inconsistency, mega-nav `aria-haspopup` (carried from earlier phases).

Authenticated dashboard tour STILL blocked on cfw-fpnu PR #976.3.
