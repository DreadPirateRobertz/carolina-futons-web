/**
 * cf-pdp-g4 (cf-lc1c G-4): call-for-price guard.
 *
 * Wix Velo's `public/productPageUtils.js#isCallForPrice` treats any price
 * ≤ $1 as a call-for-price placeholder. cf-3pwy F1 documented the
 * `catalogPriceFix.fixCallForPricePlaceholders` migration that
 * deliberately sets `price=0` on call-for-price SKUs to trigger native
 * Pro Gallery "Price unavailable" rendering.
 *
 * cfw operates in cents, so the threshold is 100. Callers should pass
 * the canonical `selectedPriceCents` from `getSelectedPriceCents()`.
 */

/** Inclusive upper bound (cents) below which a product is treated as call-for-price. */
export const CALL_FOR_PRICE_THRESHOLD_CENTS = 100;

/** Customer-facing copy when a SKU is in the call-for-price band. */
export const CALL_FOR_PRICE_TEXT = "Call for current pricing";

/**
 * Returns true when the given price-in-cents falls inside the
 * call-for-price band (≤ $1) or is otherwise non-numeric. Mirrors the
 * Wix Velo `isCallForPrice` boundary so the cfw PDP suppresses cart and
 * swaps the price label the same way the Wix Studio PDP does.
 */
export function isCallForPriceCents(cents: number): boolean {
  if (!Number.isFinite(cents)) return true;
  return cents <= CALL_FOR_PRICE_THRESHOLD_CENTS;
}

/**
 * cf-qyaf / cf-gq2l: in-store-only detection.
 *
 * Stilgar standing order: the Mesa 1000 / 3000 / 5000 mattress line is
 * sold in-store-only. Wix catalog originally encoded this as price=$0
 * with no variants. After PR #980 godfrey reported (cf-gq2l) that Mesa
 * 5000 picked up cosmetic fabric-color variants whose priceData.price is
 * still $0 — the bare variant-count check stopped firing in-store-only
 * and the cf-pdp-g4 disabled-ATC path took over with "Call for current
 * pricing" status text but no actionable CTA in the buy-box.
 *
 * Decision shape (post-cf-gq2l widening):
 *   - In-store-only  → base price ≤ $1 AND NO variant carries a price
 *                       above $1. Render a tel/visit CTA in the buy-box
 *                       and hide the ATC stack.
 *   - Call-for-price → base price ≤ $1 AND at least one variant has
 *                       price > $1. Existing cf-pdp-g4 path keeps the
 *                       picker visible + ATC disabled until the user
 *                       picks a priced variant.
 *
 * The any-positive-variant gate prevents collapsing the call-for-price
 * band: a futon frame with $0 base and 12 size-priced variants is still
 * variant-priced (the picker hydrates real prices on choice click).
 * Mesa-style cosmetic-only variants with all-$0 pricing fall into the
 * in-store-only branch, which is the right diff for cf-gq2l.
 */
type VariantPriceShape = {
  variant?: {
    priceData?: {
      price?: number | null;
    } | null;
  } | null;
};

export function isInStoreOnly(
  priceCents: number,
  variants: ReadonlyArray<VariantPriceShape>,
): boolean {
  if (!isCallForPriceCents(priceCents)) return false;
  for (const v of variants) {
    const p = v?.variant?.priceData?.price;
    // Wix variant priceData.price is in dollars. isCallForPriceCents's
    // boundary is $1 (100 cents); multiply by 100 to compare in the
    // same unit as the threshold constant.
    if (typeof p === "number" && p * 100 > CALL_FOR_PRICE_THRESHOLD_CENTS) {
      return false;
    }
  }
  return true;
}

// cf-devt: belt-and-suspenders slug guard for products whose Wix catalog price
// may not encode $0 consistently (Asheville/Sedona frames, Mesa 1000/3000
// mattresses). isInStoreOnly() handles the price path; this handles the slug
// path so the showroom CTA fires regardless of how Wix stores the price.
const IN_STORE_ONLY_SLUGS = new Set([
  "asheville-futon-frame",
  "sedona-futon-frame",
  "mesa-1000-mattress",
  "mesa-3000-mattress",
  "mesa-5000-mattress",
]);

export function isInStoreOnlySlug(slug: string): boolean {
  return IN_STORE_ONLY_SLUGS.has(slug);
}
