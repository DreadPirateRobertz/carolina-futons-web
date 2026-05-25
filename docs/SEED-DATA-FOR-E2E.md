# Seed-data template for cfw e2e suite

Once-off "what data needs to exist where" reference. Each section maps a failing e2e spec category to the underlying data gap. Fill in the values; then the spec goes green.

Site IDs: STAGING Wix `3af610bf-06fb-410d-a406-c1258fa84372` (chrisdealglass.wixstudio.com/my-site). Do NOT seed live carolinafutons.com.

---

## 1. Wix CMS collections (seed via Wix Studio dashboard → CMS → [collection] → Add item)

### 1a. `ProductSwatches` (powers PDP fabric swatch grid)
**Schema (cfw read shape):** one row per product.
```
{
  productSlug:  "kingston-futon-frame",    // matches Wix Stores product slug
  swatches:     [                           // JSON array (Object field)
    { name: "Slate Grey",  hex: "#5A5F66" },
    { name: "Khaki Tan",   hex: "#C8B388" },
    { name: "Forest Green", hex: "#264E3D" },
    { name: "Cream White", hex: "#F4F2EE" }
  ],
  fabricFamily:        "linen",             // optional filter key
  associatedProducts:  "kingston-futon-frame,solstice-futon-frame",
  inStock:             true,
  fabricName:          "Linen 4-color set"
}
```
**At minimum:** seed 4-6 rows so PDPs for Kingston/Solstice/Cambridge/etc. show a swatch grid.

### 1b. `ProductBadges`
```
{ productId: "kingston-futon-frame", badgeType: "BESTSELLER", active: true }
{ productId: "mesa-foam-mattress",    badgeType: "NEW",         active: true }
{ productId: "asheville-murphy-bed",  badgeType: "SALE",        active: true, expiresAt: "2026-07-01T00:00:00Z" }
{ productId: "sedona-mattress",       badgeType: "LOW_STOCK",   active: true }
```
**At minimum:** 2-3 rows for variety on PLP.

### 1c. `ProductQandA`
```
{
  productSlug:  "kingston-futon-frame",
  question:     "Does this frame ship assembled?",
  askedBy:      "Sarah M.",
  askedAt:      "2026-04-10T14:00:00Z",
  answer:       "It ships flat-pack with assembly hardware. Most customers assemble in 30 min.",
  answeredBy:   "Carolina Futons",
  answeredAt:   "2026-04-11T09:00:00Z",
  helpfulCount: 12,
  status:       "approved"
}
```
**At minimum:** 1-2 Q&As per popular PDP. `status="approved"` is what cfw shows.

### 1d. `ProductDimensions`
```
{
  productId:       "kingston-futon-frame",
  closedWidth:     86,  closedDepth:  37,  closedHeight: 35,  // inches, sofa mode
  openWidth:       86,  openDepth:    79,  openHeight:   17,  // inches, bed mode
  seatHeight:      18,  weight:       110, mattressSize: "Queen",
  shippingWidth:   89,  shippingDepth: 40, shippingHeight: 14, shippingWeight: 125
}
```
**At minimum:** seed dimensions for fixture products (Kingston, Solstice, Asheville Murphy, Mesa).

### 1e. `FurnitureCare`
```
{
  productId:        "kingston-futon-frame",
  material:         "wood",                  // fabric | wood | metal | leather
  cleaningMethod:   "Wipe with damp microfiber cloth; avoid harsh chemicals.",
  maintenanceTips:  "Re-tighten hardware quarterly. Apply furniture wax every 6 months.",
  warningNotes:     "Do not place near radiators or direct heat."
}
```

### 1f. `Promotions` (already seeded — verify the "March Sale" row is still active, or add a current promo)

### 1g. `NewsletterRateLimit` — auto-populated by `_checkRateLimit`. No manual seed.

---

## 2. Wix Stores products (Stores → Products → edit individual)

Required for e2e PLP + cart + checkout specs:

| Slug | Required state | Used by spec |
|---|---|---|
| `kingston-futon-frame` | Full 15-variant matrix (Size × Finish), real prices per variant, primary image is a real frame | cart-flow-e2e, variant tests, plp-fixture-smoke |
| `solstice-futon-frame` | Same pattern | cf-r7gc-mobile-finish-swap |
| `asheville-murphy-bed` | At least 1 variant in stock, real price, frame image | plp-fixture-smoke.spec.ts (4 specs) |
| `mesa-foam-mattress` | Real mattress data | shipping-payments-e2e |
| Any Sale product | `discountedPrice` set on a variant so strikethrough renders | sale-plp.spec.ts |

Per-variant requirements: each Size choice needs its own `priceData.price`; each Finish/Color choice needs its own `media` entry. Without these, variant clicks don't update price/image (the cfw `variant-selection.ts` reads exactly those fields).

---

## 3. Velo backend data (seed via Wix Studio CMS → Content Manager OR via Velo HTTP function)

### 3a. Referral codes (for `referral.spec.ts`)
At least one valid referral code in the `Referrals` collection on staging:
```
{ code: "WELCOME-50", referrerMemberId: "<some-member-id>", redeemedBy: [], expiresAt: null, status: "active" }
```
The spec also tests "invalid code shows 404" — that branch works without any seed; it just probes a bogus code.

### 3b. Survey responses (for `survey.spec.ts` + `submitSurvey` path)
Need a `Survey` collection row with a known `orderId` + `memberId` so the submitSurvey IDOR lookup succeeds:
```
{ orderId: "TEST-ORDER-001", memberId: "<member-id>", npsScore: null, comment: null }
```

### 3c. Rewards balances (for `rewards.spec.ts`)
The `/api/cross-rig` auth-guard tests don't need data — they verify rejection. But the rewards LOYALTY tests need:
```
LoyaltyAccount: { memberId: "<m>", points: 250, tier: "Bronze" }
```

---

## 4. Environment variables (cfw repo Vercel + GHA secrets)

| Var | Where | Purpose |
|---|---|---|
| `WIX_VELO_SITE_URL` | Vercel + GHA secret | ✅ Already pointing at staging |
| `CROSS_RIG_SECRET` | Vercel + GHA secret | rewards.spec.ts auth guards — value must match what cfw expects |
| `STAGING_VELO_BACKEND` | GHA secret (CI only) | If you re-introduce skip-gates, this enables them. Currently unused. |
| `GBP_ACCESS_TOKEN`, `GBP_ACCOUNT_ID`, `GBP_LOCATION_ID` | Vercel | Google Business Profile reviews. 1h token expiry; needs refresh cron. |
| `WIX_CLI_TOKEN` | stage3-velo repo secret | ✅ Already set, auto-publish works |

---

## 5. cfw fixture mode (NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1)

Preview deploys can run with `NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1` to bypass real Wix catalog and use 5 hand-curated products (cf-9izd). Useful for:
- Checkout flow tests (no real Stripe charge)
- PLP tests that need a known small product set
- Variant tests with predictable data

Set on Vercel **Preview** environment only — never production.

---

## 6. Order of operations to clear ~27 failing e2e specs

1. **Confirm Wix env vars are correct on Vercel** — especially `WIX_VELO_SITE_URL` pointing at staging
2. **Seed 1a–1e CMS collections** (1-2 rows each minimum) — kills `WDE0025` / empty-data console errors → greens many "no console errors" specs
3. **Configure Kingston's full variant matrix** in Wix Stores (15 variants with per-variant price + per-choice media) — greens cart-flow + variant-swap specs
4. **Add `CROSS_RIG_SECRET` env var** — greens `rewards.spec.ts` auth-guard specs
5. **Seed referral code + survey row** per §3 — greens referral + survey specs
6. **Re-trigger CI on the cascade PRs** (`gh run rerun <id> --failed`) — most should now go green

After this passes, the cascade can be merged via the normal CLEAN path.

---

## 7. What I (the AI) verified works today

- ✅ Newsletter signup (POST mailingListSignups → HTTP 200 + WELCOME10 dedup)
- ✅ Auto-publish stage3-velo → staging on every main merge
- ✅ All cfw-called Velo HTTP functions respond correctly (flat + dispatcher patterns)
- ✅ All 7 missing CMS collections created on staging
- ✅ Vercel `/smoke` 4/4 PASS
- ✅ CSP fix live (no upgrade-insecure-requests browser console error)
