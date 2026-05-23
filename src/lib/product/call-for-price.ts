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
 * cf-qyaf: in-store-only detection.
 *
 * Stilgar standing order: the Mesa 1000 / 3000 / 5000 mattress line is
 * sold in-store-only. Wix catalog encodes this as price=$0 with no
 * variants, so the PDP should swap the cart UX out entirely (rather
 * than the call-for-price "disabled ATC + status message" UX, which
 * the cf-pdp-g4 path uses for variant-priced products that lack data).
 *
 * Decision shape:
 *   - In-store-only  → price ≤ $1 AND variants.length === 0. Render
 *                       a tel/visit CTA, hide ATC + qty + price-lock.
 *   - Call-for-price → price ≤ $1 AND variants.length > 0. Existing
 *                       cf-pdp-g4 path (disabled ATC + status).
 *
 * The variant-count gate prevents collapsing the call-for-price band:
 * a futon frame with $0 base price and 12 variants is still a
 * variant-priced product where the picker hydrates real prices on
 * choice click. Mesa has no picker, so falling into the in-store-only
 * branch is the right diff.
 */
export function isInStoreOnly(
  priceCents: number,
  variantCount: number,
): boolean {
  return isCallForPriceCents(priceCents) && variantCount === 0;
}
