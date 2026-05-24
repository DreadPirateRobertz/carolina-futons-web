import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

import { ProductCard } from "@/components/product/ProductCard";
import type { WixProduct } from "@/lib/wix/products";

// Mock useReducedMotion so the reduced-motion branch is deterministically
// exercisable. Other framer-motion exports (LazyMotion, m.*) must stay live.
vi.mock("framer-motion", async () => {
  const actual =
    await vi.importActual<typeof import("framer-motion")>("framer-motion");
  return { ...actual, useReducedMotion: vi.fn() };
});

const { useReducedMotion } = await import("framer-motion");
const mockedReducedMotion = vi.mocked(useReducedMotion);

function buildProduct(overrides: Partial<WixProduct> = {}): WixProduct {
  const defaults = {
    _id: "p1",
    name: "Test Product",
    slug: "test-product",
    media: { mainMedia: { image: { url: "https://cdn/main.jpg" } } },
    priceData: { price: 100, formatted: { price: "$100.00" } },
  };
  return { ...defaults, ...overrides } as unknown as WixProduct;
}

beforeEach(() => {
  mockedReducedMotion.mockReturnValue(false);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ProductCard — rendering basics", () => {
  it("links to the product detail page by slug", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/products/test-product");
  });

  it("renders the primary image with the product name as alt text", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const primary = container.querySelector(
      "[data-slot='product-card-primary-image']",
    );
    // next/image proxies through /_next/image?url=…; assert the upstream URL
    // is encoded in the src rather than matching the raw URL.
    const src = primary?.getAttribute("src") ?? "";
    expect(decodeURIComponent(src)).toContain("https://cdn/main.jpg");
    expect(primary?.getAttribute("alt")).toBe("Test Product");
  });

  it("marks the wrapper with data-slot='product-card' for selector stability", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    expect(
      container.querySelector("[data-slot='product-card']"),
    ).not.toBeNull();
  });
});

describe("ProductCard — secondary image swap", () => {
  it("renders a secondary image when a second gallery entry exists", () => {
    const product = buildProduct({
      media: {
        mainMedia: { image: { url: "https://cdn/main.jpg" } },
        items: [{ image: { url: "https://cdn/alt.jpg" }, mediaType: "image" }],
      },
    } as Partial<WixProduct>);
    const { container } = render(<ProductCard product={product} />);
    const secondary = container.querySelector(
      "[data-slot='product-card-secondary-image']",
    );
    const src = secondary?.getAttribute("src") ?? "";
    expect(decodeURIComponent(src)).toContain("https://cdn/alt.jpg");
    // Decorative swap — must not compete with the primary image for AT users.
    expect(secondary?.getAttribute("aria-hidden")).toBe("true");
    expect(secondary?.getAttribute("alt")).toBe("");
  });

  it("exposes data-has-secondary='true' when a secondary image is available", () => {
    const product = buildProduct({
      media: {
        mainMedia: { image: { url: "https://cdn/main.jpg" } },
        items: [{ image: { url: "https://cdn/alt.jpg" }, mediaType: "image" }],
      },
    } as Partial<WixProduct>);
    const { container } = render(<ProductCard product={product} />);
    expect(
      container
        .querySelector("[data-slot='product-card']")
        ?.getAttribute("data-has-secondary"),
    ).toBe("true");
  });

  it("falls back to primary-only when only one image exists (no secondary DOM node)", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    expect(
      container.querySelector("[data-slot='product-card-secondary-image']"),
    ).toBeNull();
    expect(
      container
        .querySelector("[data-slot='product-card']")
        ?.getAttribute("data-has-secondary"),
    ).toBe("false");
  });
});

describe("ProductCard — reduced-motion branch", () => {
  it("marks the card with data-reduced-motion='true' when the hook returns true", () => {
    mockedReducedMotion.mockReturnValue(true);
    const { container } = render(<ProductCard product={buildProduct()} />);
    expect(
      container
        .querySelector("[data-slot='product-card']")
        ?.getAttribute("data-reduced-motion"),
    ).toBe("true");
  });

  it("omits the accent strip under reduced-motion (no transform-based decoration)", () => {
    mockedReducedMotion.mockReturnValue(true);
    const { container } = render(<ProductCard product={buildProduct()} />);
    expect(
      container.querySelector("[data-slot='product-card-accent']"),
    ).toBeNull();
  });

  it("omits the hover secondary-image layer under reduced-motion (no flash)", () => {
    mockedReducedMotion.mockReturnValue(true);
    const product = buildProduct({
      media: {
        mainMedia: { image: { url: "https://cdn/main.jpg" } },
        items: [{ image: { url: "https://cdn/alt.jpg" }, mediaType: "image" }],
      },
    } as Partial<WixProduct>);
    const { container } = render(<ProductCard product={product} />);
    expect(
      container.querySelector("[data-slot='product-card-secondary-image']"),
    ).toBeNull();
  });

  it("coerces a null hook result (SSR / no-support) to reducedMotion=false", () => {
    mockedReducedMotion.mockReturnValue(null);
    const { container } = render(<ProductCard product={buildProduct()} />);
    expect(
      container
        .querySelector("[data-slot='product-card']")
        ?.getAttribute("data-reduced-motion"),
    ).toBe("false");
  });
});

describe("ProductCard — hover lift + shadow + image zoom (cf-card-hover-lift)", () => {
  it("applies shadow-sm base + hover:shadow-lg + focus-within:shadow-lg on the card wrapper", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const card = container.querySelector("[data-slot='product-card']");
    expect(card).not.toBeNull();
    expect(card!.className).toMatch(/\bshadow-sm\b/);
    expect(card!.className).toMatch(/hover:shadow-lg/);
    expect(card!.className).toMatch(/focus-within:shadow-lg/);
    expect(card!.className).toMatch(/transition-shadow/);
  });

  it("applies group-hover:scale-[1.03] + group-focus-within:scale-[1.03] on the primary image when reduced-motion is unset", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const primary = container.querySelector(
      "[data-slot='product-card-primary-image']",
    );
    expect(primary).not.toBeNull();
    expect(primary!.className).toMatch(/group-hover:scale-\[1\.03\]/);
    expect(primary!.className).toMatch(/group-focus-within:scale-\[1\.03\]/);
    expect(primary!.className).toMatch(/transition-transform/);
  });

  it("omits the image-zoom scale classes under reduced-motion (no transform)", () => {
    mockedReducedMotion.mockReturnValue(true);
    const { container } = render(<ProductCard product={buildProduct()} />);
    const primary = container.querySelector(
      "[data-slot='product-card-primary-image']",
    );
    expect(primary).not.toBeNull();
    expect(primary!.className).not.toMatch(/scale-\[1\.03\]/);
    expect(primary!.className).not.toMatch(/transition-transform/);
  });
});

describe("ProductCard — focus/hover parity", () => {
  it("applies group classes on the Link so CSS hover/focus-within drive the same reveal", () => {
    // The motion surface is driven by Tailwind group-hover:/group-focus-within:
    // utilities — keyboard focus MUST trigger the same affordance as pointer
    // hover. Assert the Link carries the `group` class so focus-within on any
    // descendant activates the reveal chain (secondary image + accent strip).
    const { container } = render(<ProductCard product={buildProduct()} />);
    const link = container.querySelector("a");
    expect(link?.className).toMatch(/\bgroup\b/);
  });

  it("routes whileHover and whileFocus to the same variant (pointer/keyboard parity)", () => {
    // Framer-motion doesn't expose whileHover/whileFocus as DOM attributes,
    // so we can't snapshot them directly. Instead, verify the reveal layers
    // (secondary image, accent strip) use symmetric hover/focus-within
    // selectors — that's the plumbing that makes the parity hold at runtime.
    const product = buildProduct({
      media: {
        mainMedia: { image: { url: "https://cdn/main.jpg" } },
        items: [{ image: { url: "https://cdn/alt.jpg" }, mediaType: "image" }],
      },
    } as Partial<WixProduct>);
    const { container } = render(<ProductCard product={product} />);
    const secondary = container.querySelector(
      "[data-slot='product-card-secondary-image']",
    );
    const accent = container.querySelector("[data-slot='product-card-accent']");
    expect(secondary?.className).toMatch(/group-hover:/);
    expect(secondary?.className).toMatch(/group-focus-within:/);
    expect(accent?.className).toMatch(/group-hover:/);
    expect(accent?.className).toMatch(/group-focus-within:/);
  });
});

describe("ProductCard — priority + sizes wiring (cf-pdp-lcp-fetchpriority + next/image)", () => {
  // next/image strips fetchpriority from the rendered DOM in jsdom but
  // preserves loading; we pin priority via the loading attribute, and pin
  // the sizes attribute end-to-end since that's what drives srcset selection.
  it("defaults to loading='lazy' + DEFAULT_PLP_SIZES when no priority prop", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const primary = container.querySelector(
      "[data-slot='product-card-primary-image']",
    );
    expect(primary?.getAttribute("loading")).toBe("lazy");
    const sizes = primary?.getAttribute("sizes") ?? "";
    expect(sizes).toContain("25vw");
    expect(sizes).toContain("33vw");
    expect(sizes).toContain("50vw");
  });

  it("removes the lazy hint when priority is true (next/image marks it eager)", () => {
    const { container } = render(
      <ProductCard product={buildProduct()} priority />,
    );
    const primary = container.querySelector(
      "[data-slot='product-card-primary-image']",
    );
    // next/image emits no loading attr OR loading="eager" for priority cards.
    const loading = primary?.getAttribute("loading");
    expect(loading === null || loading === "eager").toBe(true);
  });

  it("respects a caller-provided sizes override (Featured strip uses tighter widths)", () => {
    const { container } = render(
      <ProductCard
        product={buildProduct()}
        sizes="(min-width: 1024px) 17vw, (min-width: 640px) 33vw, 50vw"
      />,
    );
    const primary = container.querySelector(
      "[data-slot='product-card-primary-image']",
    );
    expect(primary?.getAttribute("sizes")).toContain("17vw");
  });

  it("never marks the secondary (decorative) image as priority — always lazy", () => {
    const product = buildProduct({
      media: {
        mainMedia: { image: { url: "https://cdn/main.jpg" } },
        items: [{ image: { url: "https://cdn/alt.jpg" }, mediaType: "image" }],
      },
    } as Partial<WixProduct>);
    const { container } = render(<ProductCard product={product} priority />);
    const secondary = container.querySelector(
      "[data-slot='product-card-secondary-image']",
    );
    expect(secondary?.getAttribute("loading")).toBe("lazy");
    // Secondary is purely a hover swap — must never compete with the LCP image.
    expect(secondary?.getAttribute("fetchpriority")).toBeNull();
  });
});

describe("ProductCard — dark mode (cf-b3ai)", () => {
  it("carries dark:bg-zinc-800 on the card wrapper", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const card = container.querySelector("[data-slot='product-card']");
    expect(card?.className).toContain("dark:bg-zinc-800");
  });

  it("carries dark:border-zinc-700 on the card wrapper", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const card = container.querySelector("[data-slot='product-card']");
    expect(card?.className).toContain("dark:border-zinc-700");
  });

  it("carries dark:text-zinc-100 on the product name heading", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const heading = container.querySelector("h2");
    expect(heading?.className).toContain("dark:text-zinc-100");
  });

  it("carries dark:bg-zinc-700 on the image placeholder", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const imgWrap = container.querySelector(".aspect-square");
    expect(imgWrap?.className).toContain("dark:bg-zinc-700");
  });

  it("carries dark:text-zinc-300 on the regular price", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const price = container.querySelector("p.mt-1");
    expect(price?.className).toContain("dark:text-zinc-300");
  });

  it("carries dark:text-zinc-400 on the strikethrough original price (WCAG AA ≥4.5:1 on zinc-800)", () => {
    const product = buildProduct({
      priceData: {
        price: 200,
        discountedPrice: 150,
        formatted: { price: "$200.00", discountedPrice: "$150.00" },
      },
    });
    const { container } = render(<ProductCard product={product} />);
    const strikeSpan = container.querySelector("span.line-through");
    expect(strikeSpan?.className).toContain("dark:text-zinc-400");
  });

  it("carries dark:text-red-400 on the discounted price", () => {
    const product = buildProduct({
      priceData: {
        price: 200,
        discountedPrice: 150,
        formatted: { price: "$200.00", discountedPrice: "$150.00" },
      },
    });
    const { container } = render(<ProductCard product={product} />);
    const saleSpan = container.querySelector("span.font-medium.text-red-600");
    expect(saleSpan?.className).toContain("dark:text-red-400");
  });
});

describe("ProductCard — ribbon badge overlay (cf-30d5)", () => {
  it("renders a [data-testid='product-badge'] pill when product.ribbon is set", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ ribbon: "New Arrival" } as Partial<WixProduct>)} />,
    );
    const badge = container.querySelector("[data-testid='product-badge']");
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toBe("New Arrival");
  });

  it("renders 'Sale' badge (red) when discountedPrice < price and no ribbon", () => {
    const product = buildProduct({
      priceData: { price: 200, discountedPrice: 150, formatted: { price: "$200.00", discountedPrice: "$150.00" } },
    });
    const { container } = render(<ProductCard product={product} />);
    const badge = container.querySelector("[data-testid='product-badge']");
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toBe("Sale");
    expect(badge?.className).toContain("bg-red-600");
  });

  it("uses cf-cta color for non-sale ribbons (e.g. 'New Arrival')", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ ribbon: "New Arrival" } as Partial<WixProduct>)} />,
    );
    const badge = container.querySelector("[data-testid='product-badge']");
    expect(badge?.className).toContain("bg-cf-cta");
    expect(badge?.className).not.toContain("bg-red-600");
  });

  it("prefers ribbon over the discount-derived 'Sale' label", () => {
    const product = buildProduct({
      ribbon: "Clearance",
      priceData: { price: 200, discountedPrice: 150, formatted: { price: "$200.00", discountedPrice: "$150.00" } },
    } as Partial<WixProduct>);
    const { container } = render(<ProductCard product={product} />);
    const badge = container.querySelector("[data-testid='product-badge']");
    expect(badge?.textContent).toBe("Clearance");
  });

  it("omits the badge when no ribbon and no discount", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    expect(container.querySelector("[data-testid='product-badge']")).toBeNull();
  });

  it("omits the badge when ribbon is an empty string", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ ribbon: "" } as Partial<WixProduct>)} />,
    );
    expect(container.querySelector("[data-testid='product-badge']")).toBeNull();
  });
});

// cf-lmwq (cf-zmsq.followup): the outer <Link> was previously
// `focus:outline-none` with no replacement ring — keyboard users tabbing
// through the PLP grid saw no focus affordance on the card click target
// beyond the focus-within border on the parent motion.div. Add an
// explicit cf-cta focus-visible ring matching the site-wide convention.
describe("ProductCard — focus-visible ring on outer Link (cf-lmwq)", () => {
  it("the outer card Link carries focus-visible:ring-cf-cta in its classList", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const link = container.querySelector("a[href]");
    expect(link).not.toBeNull();
    const classes = (link?.className ?? "").split(/\s+/);
    expect(classes).toContain("focus-visible:ring-cf-cta");
  });

  it("the outer card Link uses focus-visible:outline-none (not bare focus:outline-none)", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const link = container.querySelector("a[href]");
    const classes = (link?.className ?? "").split(/\s+/);
    // We're moving away from `focus:outline-none` (strips outline for any
    // focus — including click — without re-adding a visible cue) to
    // `focus-visible:outline-none` paired with the cf-cta ring. The bare
    // `focus:outline-none` must NOT remain as the only outline-handling
    // class.
    expect(classes).toContain("focus-visible:outline-none");
  });

  it("the outer card Link has focus-visible:ring-2 + ring-offset-2 for ring visibility", () => {
    const { container } = render(<ProductCard product={buildProduct()} />);
    const link = container.querySelector("a[href]");
    const classes = (link?.className ?? "").split(/\s+/);
    expect(classes).toContain("focus-visible:ring-2");
    expect(classes).toContain("focus-visible:ring-offset-2");
  });
});

// -------------------------------------------------------------------
// cf-6zba — price-decimal consistency on the discount strikethrough path.
//
// cf-gm5d (2b348907) chose "$319" (no .00 on whole dollars) as the
// canonical site-wide format and routed getSelectedPrice + formatPlpPrice
// through normalizeWixPrice. ProductCard's strikethrough branch was
// missed — it reads product.priceData.formatted.price /
// formatted.discountedPrice directly, so sale cards still showed
// "$619.00" while PLP+PDP elsewhere said "$619". Mayor's diagnosis was
// inverted ("fix Charleston PDP to match") — the leak is here.
// -------------------------------------------------------------------
describe("ProductCard — discount strikethrough decimal normalization (cf-6zba)", () => {
  it("strips trailing .00 from the strikethrough original price", () => {
    const product = buildProduct({
      priceData: {
        price: 619,
        discountedPrice: 499,
        formatted: { price: "$619.00", discountedPrice: "$499.00" },
      },
    });
    const { container } = render(<ProductCard product={product} />);
    const strikeSpan = container.querySelector("span.line-through");
    expect(strikeSpan?.textContent).toBe("$619");
  });

  it("strips trailing .00 from the discounted price", () => {
    const product = buildProduct({
      priceData: {
        price: 619,
        discountedPrice: 499,
        formatted: { price: "$619.00", discountedPrice: "$499.00" },
      },
    });
    const { container } = render(<ProductCard product={product} />);
    const saleSpan = container.querySelector(
      "span.font-medium.text-red-600",
    );
    expect(saleSpan?.textContent).toBe("$499");
  });

  it("preserves non-zero cents on the strikethrough path", () => {
    const product = buildProduct({
      priceData: {
        price: 619.5,
        discountedPrice: 499.95,
        formatted: { price: "$619.50", discountedPrice: "$499.95" },
      },
    });
    const { container } = render(<ProductCard product={product} />);
    expect(container.querySelector("span.line-through")?.textContent).toBe(
      "$619.50",
    );
    expect(
      container.querySelector("span.font-medium.text-red-600")?.textContent,
    ).toBe("$499.95");
  });
});

// cf-7ofg (PR #998): Compare button `bottom-12 right-2` overlapped <h2> on
// tall cards. Fixed by anchoring an aspect-square overlay to card top-0, so
// the button's bottom-2/right-2 is relative to the image zone, not the card.
//
// cf-7ofg (PR #1008, this PR): PR #998's overlay carried `aria-hidden="true"`,
// silently hiding AddToCompareButton from the screen-reader tree. Fix: remove
// aria-hidden; the overlay is layout-only and must not suppress its children.
describe("ProductCard — Compare overlay a11y fix + positioning contract (cf-7ofg)", () => {
  it("renders the compare overlay with data-slot='compare-overlay'", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ slug: "kingston" })} />,
    );
    const overlay = container.querySelector("[data-slot='compare-overlay']");
    expect(overlay).not.toBeNull();
  });

  it("compare overlay is aspect-square and anchored to card top-0 (not bottom-N)", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ slug: "kingston" })} />,
    );
    const overlay = container.querySelector("[data-slot='compare-overlay']");
    const classes = (overlay?.className ?? "").split(/\s+/);
    expect(classes).toContain("aspect-square");
    expect(classes).toContain("top-0");
    // Guard against reverting to bottom-N anchor (the PR #998 positioning fix)
    expect(overlay?.className).not.toMatch(/\bbottom-\d/);
  });

  it("compare overlay does NOT carry aria-hidden (the PR #1008 regression guard)", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ slug: "kingston" })} />,
    );
    const overlay = container.querySelector("[data-slot='compare-overlay']");
    expect(overlay?.getAttribute("aria-hidden")).toBeNull();
  });

  it("compare overlay renders outside the <Link> to avoid button-in-anchor nesting", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ slug: "kingston" })} />,
    );
    const link = container.querySelector("a[href]");
    const overlayInsideLink = link?.querySelector("[data-slot='compare-overlay']");
    expect(overlayInsideLink).toBeNull();
  });

  it("compare overlay has pointer-events-none so card clicks pass through to the Link", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ slug: "kingston" })} />,
    );
    const overlay = container.querySelector("[data-slot='compare-overlay']");
    expect(overlay?.className).toMatch(/pointer-events-none/);
  });

  it("AddToCompareButton wrapper restores pointer-events-auto so the button is clickable", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ slug: "kingston" })} />,
    );
    const overlay = container.querySelector("[data-slot='compare-overlay']");
    const btnWrapper = overlay?.querySelector("[data-testid='add-to-compare']")?.parentElement;
    expect(btnWrapper?.className).toMatch(/pointer-events-auto/);
  });

  it("AddToCompareButton is a descendant of the compare overlay", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ slug: "kingston" })} />,
    );
    const overlay = container.querySelector("[data-slot='compare-overlay']");
    const btn = overlay?.querySelector("[data-testid='add-to-compare']");
    expect(btn).not.toBeNull();
  });

  it("compare overlay renders under reduced-motion and still has no aria-hidden", () => {
    mockedReducedMotion.mockReturnValue(true);
    const { container } = render(
      <ProductCard product={buildProduct({ slug: "kingston" })} />,
    );
    const overlay = container.querySelector("[data-slot='compare-overlay']");
    expect(overlay).not.toBeNull();
    expect(overlay?.getAttribute("aria-hidden")).toBeNull();
  });

  it("omits compare overlay when product has no slug", () => {
    const { container } = render(
      <ProductCard product={buildProduct({ slug: undefined })} />,
    );
    const overlay = container.querySelector("[data-slot='compare-overlay']");
    expect(overlay).toBeNull();
  });
});
