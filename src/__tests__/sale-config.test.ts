// cf-ogzg: unit tests for the centralized sale configuration module.
// Validates that the exports are well-formed and the categories.ts sale entries
// no longer use the discount-filter path.

import { describe, expect, it } from "vitest";
import {
  FEATURED_SALE_PRODUCTS,
  SALE_COLLECTION_SLUGS,
  SALE_CTA_HREF,
  SALE_END_DATE,
  SALE_PROMO_CODE,
} from "@/lib/sale/config";
import { SHOP_CATEGORIES } from "@/lib/shop/categories";

describe("sale config exports", () => {
  it("SALE_PROMO_CODE is a non-empty string", () => {
    expect(SALE_PROMO_CODE).toBeTypeOf("string");
    expect(SALE_PROMO_CODE.length).toBeGreaterThan(0);
  });

  it("SALE_END_DATE is a valid Date that has not yet expired", () => {
    expect(SALE_END_DATE).toBeInstanceOf(Date);
    expect(Number.isNaN(SALE_END_DATE.getTime())).toBe(false);
    // Catches stale config: an expired SALE_END_DATE causes the lightbox
    // `if (expired) return` guard to suppress the modal for all users.
    expect(SALE_END_DATE.getTime()).toBeGreaterThan(Date.now());
  });

  it("SALE_CTA_HREF points at the spring-sale landing page", () => {
    expect(SALE_CTA_HREF).toBe("/spring-sale");
  });

  it("FEATURED_SALE_PRODUCTS is a non-empty array of well-formed entries", () => {
    expect(Array.isArray(FEATURED_SALE_PRODUCTS)).toBe(true);
    expect(FEATURED_SALE_PRODUCTS.length).toBeGreaterThan(0);
    for (const product of FEATURED_SALE_PRODUCTS) {
      expect(product.name).toBeTypeOf("string");
      expect(product.href.startsWith("/products/")).toBe(true);
      expect(product.price).toBeTypeOf("string");
      expect(product.badge).toBeTypeOf("string");
    }
  });
});

describe("SALE_COLLECTION_SLUGS", () => {
  it("contains 'sale' and 'mattresses-sale' — must match the Wix collection slugs", () => {
    expect(SALE_COLLECTION_SLUGS).toContain("sale");
    expect(SALE_COLLECTION_SLUGS).toContain("mattresses-sale");
  });
});

describe("sale categories — collection-based (cf-ogzg unification)", () => {
  it.each(["sale", "mattresses-sale"])(
    "'%s' category has no filter (now Wix collection-based, not discount-filtered)",
    (slug) => {
      const cat = SHOP_CATEGORIES.find((c) => c.slug === slug);
      expect(cat).toBeDefined();
      // After cf-ogzg the category resolves via Wix collection membership,
      // not the client-side discount filter. The filter field must be absent.
      expect((cat as { filter?: string }).filter).toBeUndefined();
      // sourceSlug is only required for derived (filtered) categories.
      expect((cat as { sourceSlug?: string }).sourceSlug).toBeUndefined();
    },
  );

  it("'sale' collectionSlug is 'sale' — same slug HomeSaleStrip queries first", () => {
    expect(SHOP_CATEGORIES.find((c) => c.slug === "sale")?.collectionSlug).toBe(
      "sale",
    );
  });

  it("'mattresses-sale' collectionSlug is 'mattresses-sale' — same slug HomeSaleStrip queries as fallback", () => {
    expect(
      SHOP_CATEGORIES.find((c) => c.slug === "mattresses-sale")?.collectionSlug,
    ).toBe("mattresses-sale");
  });
});
