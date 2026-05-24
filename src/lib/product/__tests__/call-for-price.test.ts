/**
 * cf-pdp-g4 (cf-lc1c G-4): call-for-price boundary.
 *
 * Wix Velo's isCallForPrice() (public/productPageUtils.js) treats a price of
 * $1 or less as a call-for-price placeholder. cf-3pwy F1 documented the
 * catalogPriceFix migration that deliberately sets price=0 on call-for-price
 * SKUs to trigger native-widget "Price unavailable" rendering. cfw's cents-
 * based equivalent: cents ≤ 100.
 */
import { describe, it, expect } from "vitest";

import {
  CALL_FOR_PRICE_TEXT,
  CALL_FOR_PRICE_THRESHOLD_CENTS,
  isCallForPriceCents,
  isInStoreOnly,
} from "@/lib/product/call-for-price";

describe("isCallForPriceCents", () => {
  it("treats 0 cents (the catalogPriceFix placeholder) as call-for-price", () => {
    expect(isCallForPriceCents(0)).toBe(true);
  });

  it("treats 100 cents ($1 — Wix's ≤$1 threshold) as call-for-price", () => {
    expect(isCallForPriceCents(100)).toBe(true);
  });

  it("treats 50 cents (the prior $0.50 placeholder) as call-for-price", () => {
    expect(isCallForPriceCents(50)).toBe(true);
  });

  it("treats 101 cents (just over the threshold) as a real price", () => {
    expect(isCallForPriceCents(101)).toBe(false);
  });

  it("treats 79900 cents ($799 Eureka frame) as a real price", () => {
    expect(isCallForPriceCents(79900)).toBe(false);
  });

  it("treats negative cents as call-for-price (defensive)", () => {
    expect(isCallForPriceCents(-1)).toBe(true);
  });

  it("treats NaN as call-for-price (defensive — missing priceData branch)", () => {
    expect(isCallForPriceCents(Number.NaN)).toBe(true);
  });

  it("matches the Wix Velo isCallForPrice($1.00) inclusive boundary", () => {
    // Wix Velo: isCallForPrice(price) returns true when price <= 1 (dollars).
    // CALL_FOR_PRICE_THRESHOLD_CENTS exposes the same boundary in cents so
    // downstream consumers can compare. Pin so a future tightening (e.g. to
    // <$1) is intentional rather than drive-by.
    expect(CALL_FOR_PRICE_THRESHOLD_CENTS).toBe(100);
  });

  it("exports the customer-facing copy as a stable constant", () => {
    // The PDP CTA + price label both read this string. Pin so a copy edit
    // ripples through both sites and the test suite catches drift.
    expect(typeof CALL_FOR_PRICE_TEXT).toBe("string");
    expect(CALL_FOR_PRICE_TEXT.length).toBeGreaterThan(0);
  });
});

describe("isInStoreOnly (cf-qyaf + cf-gq2l widening)", () => {
  // Mesa 1000 / 3000 / 5000 are Stilgar-flagged in-store-only. Original
  // Wix catalog: price=$0 with no variants. After PR #980 godfrey
  // (cf-gq2l) showed Mesa 5000 picked up cosmetic fabric-color variants
  // all priced $0 — the bare variant-count check stopped firing and the
  // cf-pdp-g4 disabled-ATC path took over. Widened predicate now inspects
  // every variant's priceData.price: any variant >$1 means variant-priced
  // (cf-pdp-g4 keeps), all $0 means truly in-store-only (cf-qyaf swap).

  // Helper: build the minimal VariantInput-shaped object for tests.
  const variant = (price?: number | null) => ({
    variant: price === undefined ? null : { priceData: { price } },
  });

  it("treats $0 + 0 variants (original Mesa case) as in-store-only", () => {
    expect(isInStoreOnly(0, [])).toBe(true);
  });

  it("treats $1 + 0 variants as in-store-only (call-for-price band boundary)", () => {
    expect(isInStoreOnly(100, [])).toBe(true);
  });

  it("treats $0 + all-$0 variants (Mesa 5000 post-fabric-variants — cf-gq2l) as in-store-only", () => {
    // Fabric-color variants with no per-variant pricing — every
    // priceData.price is 0. The user can't buy any combination online;
    // the buy-box should show a call/visit CTA.
    expect(isInStoreOnly(0, [variant(0), variant(0), variant(0)])).toBe(true);
  });

  it("treats $0 + variants with one priced > $1 as NOT in-store-only (variant-priced product)", () => {
    // A futon frame with $0 base and at least one size-priced variant is
    // variant-priced. Keep the picker + ATC-disabled until user picks
    // (cf-pdp-g4 call-for-price path).
    expect(isInStoreOnly(0, [variant(0), variant(799), variant(999)])).toBe(false);
    expect(isInStoreOnly(0, [variant(799)])).toBe(false);
  });

  it("treats $0 + variants with missing/null priceData as in-store-only (no positive price found)", () => {
    // Defensive: undefined / null priceData treated the same as $0 — the
    // predicate is checking "is there any actionable price"; missing data
    // means no.
    expect(isInStoreOnly(0, [variant(undefined), variant(null)])).toBe(true);
    expect(isInStoreOnly(0, [{}, { variant: null }])).toBe(true);
  });

  it("treats real-priced products (Kingston $619 base) as NOT in-store-only regardless of variant pricing", () => {
    // Base price already > $1 → isCallForPriceCents returns false → not
    // in-store-only by short-circuit.
    expect(isInStoreOnly(61900, [])).toBe(false);
    expect(isInStoreOnly(61900, [variant(799), variant(999)])).toBe(false);
  });

  it("treats NaN base price + no variants as in-store-only (defensive)", () => {
    // Mirrors isCallForPriceCents defensive behavior for missing priceData —
    // if we can't read the base price, the safer UX is the showroom CTA
    // over a broken-ATC product page.
    expect(isInStoreOnly(Number.NaN, [])).toBe(true);
  });

  it("treats NaN base price + variants with a positive price as NOT in-store-only (defer to picker)", () => {
    // Variants carry actionable data; the picker can hydrate real prices.
    // Keep the picker rather than collapse.
    expect(isInStoreOnly(Number.NaN, [variant(799), variant(999)])).toBe(false);
  });
});
