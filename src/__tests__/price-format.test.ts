import { describe, it, expect } from "vitest";
import { normalizeWixPrice } from "@/lib/format/price";
import { getSelectedPrice } from "@/lib/product/variant-selection";
import { formatPlpPrice } from "@/lib/product/plp-price";

describe("normalizeWixPrice", () => {
  it('strips trailing .00 from whole-dollar string', () => {
    expect(normalizeWixPrice("$319.00")).toBe("$319");
  });

  it('leaves cents intact for non-whole amounts', () => {
    expect(normalizeWixPrice("$319.50")).toBe("$319.50");
  });

  it('handles comma-formatted prices', () => {
    expect(normalizeWixPrice("$1,299.00")).toBe("$1,299");
  });

  it('handles zero price', () => {
    expect(normalizeWixPrice("$0.00")).toBe("$0");
  });

  it('passes through empty string', () => {
    expect(normalizeWixPrice("")).toBe("");
  });

  it('does not strip .00 mid-string', () => {
    expect(normalizeWixPrice("$1,200.00 USD")).toBe("$1,200.00 USD");
  });
});

describe("getSelectedPrice — normalizes Wix formatted string", () => {
  const variants = [
    {
      _id: "v1",
      choices: { Size: "Queen" },
      variant: {
        priceData: {
          price: 319,
          currency: "USD",
          formatted: { price: "$319.00" },
        },
      },
    },
  ];

  it('strips .00 from Wix formatted.price', () => {
    expect(getSelectedPrice(variants, { Size: "Queen" }, "$319.00")).toBe("$319");
  });

  it('preserves non-zero cents from Wix formatted.price', () => {
    const variantsWithCents = [
      {
        _id: "v2",
        choices: { Size: "Twin" },
        variant: {
          priceData: {
            price: 249.99,
            currency: "USD",
            formatted: { price: "$249.99" },
          },
        },
      },
    ];
    expect(getSelectedPrice(variantsWithCents, { Size: "Twin" }, "$249.99")).toBe("$249.99");
  });
});

describe("formatPlpPrice — normalizes Wix baseFormatted", () => {
  it('strips .00 from Wix baseFormatted when no range', () => {
    expect(
      formatPlpPrice({
        priceData: {
          price: 499,
          currency: "USD",
          formatted: { price: "$499.00" },
        },
      }),
    ).toBe("$499");
  });

  it('preserves cents when present', () => {
    expect(
      formatPlpPrice({
        priceData: {
          price: 499.5,
          currency: "USD",
          formatted: { price: "$499.50" },
        },
      }),
    ).toBe("$499.50");
  });

  it('still returns empty for $0 base price', () => {
    expect(
      formatPlpPrice({
        priceData: { price: 0, currency: "USD", formatted: { price: "$0.00" } },
      }),
    ).toBe("");
  });
});
