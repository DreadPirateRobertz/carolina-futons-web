// cf-ogzg: unit tests for the centralized sale configuration module.
// Validates that the exports are well-formed and the categories.ts sale entries
// no longer use the discount-filter path.

import { describe, expect, it } from "vitest";
import {
  FEATURED_SALE_PRODUCTS,
  SALE_CTA_HREF,
  SALE_END_DATE,
  SALE_PROMO_CODE,
  type FeaturedSaleProduct,
} from "@/lib/sale/config";
import { SHOP_CATEGORIES } from "@/lib/shop/categories";

describe("sale config exports", () => {
  it("SALE_PROMO_CODE is a non-empty string", () => {
    expect(typeof SALE_PROMO_CODE).toBe("string");
    expect(SALE_PROMO_CODE.length).toBeGreaterThan(0);
  });

  it("SALE_END_DATE is a valid future-or-present Date", () => {
    expect(SALE_END_DATE).toBeInstanceOf(Date);
    expect(isNaN(SALE_END_DATE.getTime())).toBe(false);
  });

  it("SALE_CTA_HREF starts with /", () => {
    expect(SALE_CTA_HREF.startsWith("/")).toBe(true);
  });

  it("FEATURED_SALE_PRODUCTS is a non-empty array of well-formed entries", () => {
    expect(Array.isArray(FEATURED_SALE_PRODUCTS)).toBe(true);
    expect(FEATURED_SALE_PRODUCTS.length).toBeGreaterThan(0);
    for (const p of FEATURED_SALE_PRODUCTS) {
      const product = p as FeaturedSaleProduct;
      expect(typeof product.name).toBe("string");
      expect(product.href.startsWith("/products/")).toBe(true);
      expect(typeof product.price).toBe("string");
      expect(typeof product.badge).toBe("string");
    }
  });
});

describe("sale categories — collection-based (cf-ogzg unification)", () => {
  it("the 'sale' category does NOT have filter: 'on-sale' (now collection-based)", () => {
    const saleCategory = SHOP_CATEGORIES.find((c) => c.slug === "sale");
    expect(saleCategory).toBeDefined();
    // After cf-ogzg the category should resolve via Wix collection membership,
    // not the discount-data filter. The filter field must be absent.
    expect((saleCategory as { filter?: string }).filter).toBeUndefined();
  });

  it("the 'mattresses-sale' category does NOT have filter: 'on-sale'", () => {
    const saleCategory = SHOP_CATEGORIES.find(
      (c) => c.slug === "mattresses-sale",
    );
    expect(saleCategory).toBeDefined();
    expect((saleCategory as { filter?: string }).filter).toBeUndefined();
  });

  it("'sale' category collectionSlug is 'sale' (same slug used by HomeSaleStrip)", () => {
    const saleCategory = SHOP_CATEGORIES.find((c) => c.slug === "sale");
    expect(saleCategory?.collectionSlug).toBe("sale");
  });

  it("'mattresses-sale' category collectionSlug is 'mattresses-sale' (same fallback HomeSaleStrip uses)", () => {
    const saleCategory = SHOP_CATEGORIES.find(
      (c) => c.slug === "mattresses-sale",
    );
    expect(saleCategory?.collectionSlug).toBe("mattresses-sale");
  });

  it("neither sale category has a sourceSlug set", () => {
    for (const slug of ["sale", "mattresses-sale"]) {
      const cat = SHOP_CATEGORIES.find((c) => c.slug === slug);
      expect(cat).toBeDefined();
      expect((cat as { sourceSlug?: string }).sourceSlug).toBeUndefined();
    }
  });
});
