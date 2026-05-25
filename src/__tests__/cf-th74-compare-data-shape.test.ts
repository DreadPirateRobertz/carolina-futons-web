// cf-th74: tests for getCompareAttribute against the real Wix product shape.
//
// Why this test file exists:
//   The existing src/__tests__/compare.test.ts uses mock products with
//   `additionalInfoSections` shaped to match the cfw label set
//   ("Frame Material", "Weight Capacity", …). Real Wix Stores products
//   for cfw store those same attributes as `productOptions[*].name` /
//   `choices`, not as additionalInfoSections — so the lookup misses and
//   every cell renders "—" (Stilgar repro). Mocks shaped exactly to match
//   the consumer hid the schema mismatch.
//
//   These tests use the actual Wix shape (productOptions + priceRange +
//   variant-only priceData) and assert each attribute resolves correctly.
//   Together with the existing additionalInfoSections coverage they pin
//   the *both-shapes* contract so future migrations don't drop either.

import { describe, it, expect } from "vitest";

import {
  getCompareAttribute,
  type CompareProduct,
} from "@/lib/product/compare";

/**
 * Realistic Wix Stores product shape for a variant-priced futon frame:
 *   - manageVariants=true ⇒ priceData empty / $0, priceRange has the spread
 *   - productOptions hold the picker dimensions ("Frame Material", "Mattress Size")
 *   - additionalInfoSections hold the static spec rows ("Closed Dimensions" etc.)
 *
 * Numbers match the cf-th74 repro narrative (Stilgar Kingston Twin/Full/Queen).
 */
const kingstonFutonFrame: CompareProduct = {
  _id: "wix-product-kingston",
  slug: "kingston-futon-frame",
  name: "Kingston Futon Frame",
  inStock: true,
  numericRating: 4.6,
  // manageVariants product — top-level price is the $0 placeholder.
  priceData: {
    price: 0,
    currency: "USD",
    formatted: { price: "$0.00" },
  },
  priceRange: {
    minValue: 619,
    maxValue: 899,
  },
  productOptions: [
    {
      name: "Frame Material",
      choices: [
        { value: "Solid Oak" },
        { value: "Maple" },
        { value: "Cherry" },
      ],
    },
    {
      name: "Mattress Size",
      choices: [
        { value: "Twin" },
        { value: "Full" },
        { value: "Queen" },
        { value: "King" },
      ],
    },
  ],
  additionalInfoSections: [
    {
      title: "Closed Dimensions",
      description: '75" x 33" x 32"',
    },
    {
      title: "Weight Capacity",
      description: "<p>500 lbs</p>",
    },
  ],
};

describe("getCompareAttribute — productOptions resolution (cf-th74 bug 1)", () => {
  it("resolves Frame Material from productOptions when present", () => {
    // Stilgar repro: this row showed "—" because the lookup only checked
    // additionalInfoSections. Real Wix products carry frame material as a
    // picker option, not a spec row. Join is comma+space for table-cell
    // readability.
    expect(getCompareAttribute(kingstonFutonFrame, "Frame Material")).toBe(
      "Solid Oak, Maple, Cherry",
    );
  });

  it("resolves Mattress Size from productOptions when present", () => {
    expect(getCompareAttribute(kingstonFutonFrame, "Mattress Size")).toBe(
      "Twin, Full, Queen, King",
    );
  });

  it("still reads from additionalInfoSections when an attribute lives there", () => {
    // Cohabitation: same product carries Frame Material in productOptions
    // and Closed Dimensions in additionalInfoSections. Both paths must work.
    expect(getCompareAttribute(kingstonFutonFrame, "Closed Dimensions")).toBe(
      '75" x 33" x 32"',
    );
  });

  it("strips HTML from additionalInfoSections descriptions (regression — existing behavior preserved)", () => {
    expect(getCompareAttribute(kingstonFutonFrame, "Weight Capacity")).toBe(
      "500 lbs",
    );
  });

  it("prefers productOptions over additionalInfoSections when both define the same label", () => {
    // If a catalog editor adds a spec row that shadows a picker option,
    // the picker option is the source of truth — it's what the shopper
    // can actually choose at PDP.
    const product: CompareProduct = {
      productOptions: [
        { name: "Frame Material", choices: [{ value: "Oak" }] },
      ],
      additionalInfoSections: [
        { title: "Frame Material", description: "Particle board" },
      ],
    };
    expect(getCompareAttribute(product, "Frame Material")).toBe("Oak");
  });

  it("matches productOption name case-insensitively", () => {
    // Wix CMS does not normalize casing; tolerate "frame material" /
    // "FRAME MATERIAL" so a catalog typo doesn't surface as "—".
    const product: CompareProduct = {
      productOptions: [
        { name: "frame material", choices: [{ value: "Oak" }] },
      ],
    };
    expect(getCompareAttribute(product, "Frame Material")).toBe("Oak");
  });

  it("falls through to additionalInfoSections when productOptions exists but lacks the label", () => {
    const product: CompareProduct = {
      productOptions: [
        { name: "Mattress Size", choices: [{ value: "Twin" }] },
      ],
      additionalInfoSections: [
        { title: "Weight Capacity", description: "500 lbs" },
      ],
    };
    expect(getCompareAttribute(product, "Weight Capacity")).toBe("500 lbs");
  });

  it("returns '—' when neither source has the label", () => {
    const product: CompareProduct = {
      productOptions: [
        { name: "Mattress Size", choices: [{ value: "Twin" }] },
      ],
    };
    expect(getCompareAttribute(product, "Seat Height")).toBe("—");
  });

  it("skips a productOption that has an empty choices list", () => {
    // Wix can emit `{ name, choices: [] }` for a half-configured option;
    // treat it as missing so we fall through rather than render an empty
    // join.
    const product: CompareProduct = {
      productOptions: [{ name: "Frame Material", choices: [] }],
      additionalInfoSections: [
        { title: "Frame Material", description: "Solid hardwood" },
      ],
    };
    expect(getCompareAttribute(product, "Frame Material")).toBe(
      "Solid hardwood",
    );
  });

  it("ignores choices whose value is missing or blank", () => {
    const product: CompareProduct = {
      productOptions: [
        {
          name: "Frame Material",
          choices: [
            { value: "Oak" },
            { value: "" },
            { value: null },
            { value: "Maple" },
          ],
        },
      ],
    };
    expect(getCompareAttribute(product, "Frame Material")).toBe("Oak, Maple");
  });
});

describe("getCompareAttribute — Price via formatPlpPrice (cf-th74 bug 2)", () => {
  it('renders "From $min" for the realistic manageVariants Kingston case (basePrice $0)', () => {
    // The cf-24q symptom on a comparison cell: rendering priceData.formatted.price
    // for a manageVariants product printed "$0.00" — equivalent to "—" in the
    // shopper's mind, and worse than missing data. Reuse the canonical
    // formatPlpPrice helper so /compare matches /shop tile pricing exactly.
    // Wix manageVariants products almost always carry basePrice=0 (the variant
    // prices are the truth), so "From $619" is the path real catalogs hit.
    expect(getCompareAttribute(kingstonFutonFrame, "Price")).toBe("From $619");
  });

  it('renders "$min – $max" when a non-zero baseline price is set alongside the range', () => {
    // Less common: a catalog editor pins an explicit baseline (e.g. the
    // cheapest variant's price) on priceData.price in addition to the
    // priceRange — formatPlpPrice surfaces the spread.
    const product: CompareProduct = {
      priceData: { price: 619, currency: "USD", formatted: { price: "$619.00" } },
      priceRange: { minValue: 619, maxValue: 899 },
    };
    expect(getCompareAttribute(product, "Price")).toBe("$619 – $899");
  });

  it("renders the single price when min === max", () => {
    const product: CompareProduct = {
      priceData: { price: 0, currency: "USD" },
      priceRange: { minValue: 339, maxValue: 339 },
    };
    expect(getCompareAttribute(product, "Price")).toBe("$339");
  });

  it("uses priceData.formatted for fixed-price products with no priceRange", () => {
    const product: CompareProduct = {
      priceData: {
        price: 89,
        currency: "USD",
        formatted: { price: "$89.00" },
      },
    };
    // Without a priceRange the canonical formatter normalizes the
    // catalog-formatted string — strips trailing ".00" for whole-dollar amounts.
    expect(getCompareAttribute(product, "Price")).toBe("$89");
  });

  it("returns '—' when there is no price data at all", () => {
    expect(getCompareAttribute({}, "Price")).toBe("—");
  });
});

// cf-qheq: OPTION_ALIASES bridge — Wix catalog names "Size" and "Color"
// whereas compare attributes label them "Mattress Size" and "Available Fabrics".
// These tests pin the alias resolution so a future rename doesn't silently
// regress every aliased row back to "—".
describe("getCompareAttribute — OPTION_ALIASES (cf-qheq)", () => {
  it('resolves "Mattress Size" via alias when Wix option is named "Size"', () => {
    const product: CompareProduct = {
      productOptions: [{ name: "Size", choices: [{ value: "Twin" }, { value: "Full" }] }],
    };
    expect(getCompareAttribute(product, "Mattress Size")).toBe("Twin, Full");
  });

  it('resolves "Available Fabrics" via alias when Wix option is named "Color"', () => {
    const product: CompareProduct = {
      productOptions: [
        { name: "Color", choices: [{ value: "Natural" }, { value: "Chocolate" }] },
      ],
    };
    expect(getCompareAttribute(product, "Available Fabrics")).toBe(
      "Natural, Chocolate",
    );
  });

  it("prefers direct-match over alias when both exist", () => {
    // A product that has BOTH "Mattress Size" (direct) and "Size" (alias target).
    // Direct match must win so catalog editors naming the option correctly
    // don't get overridden by the alias fallback.
    const product: CompareProduct = {
      productOptions: [
        { name: "Mattress Size", choices: [{ value: "Queen" }] },
        { name: "Size", choices: [{ value: "Twin" }] },
      ],
    };
    expect(getCompareAttribute(product, "Mattress Size")).toBe("Queen");
  });

  it('returns "—" for an unknown label that has no alias', () => {
    const product: CompareProduct = {
      productOptions: [{ name: "Color", choices: [{ value: "Ebony" }] }],
    };
    // "Frame Color" is not in OPTION_ALIASES and doesn't directly match "Color"
    expect(getCompareAttribute(product, "Frame Color")).toBe("—");
  });
});
