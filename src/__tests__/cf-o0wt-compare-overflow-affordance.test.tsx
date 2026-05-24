// cf-o0wt: horizontal-scroll affordance on /compare's CompareTable.
//
// Stilgar / godfrey 2026-05-22: the table has overflow-x-auto already, but
// the right edge gave no visual cue on tablets / narrow viewports with
// ≥3 products. Users didn't realize more columns existed past the fold.
// Fix adds (1) an aria-hidden gradient mask anchored to the right edge as
// a sighted-user cue, and (2) a labelled scroll region (role + aria-label
// + tabIndex) so AT and keyboard-only users get the same affordance.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { CompareTable } from "@/components/compare/CompareTable";
import type { CompareProduct } from "@/lib/product/compare";

const FIXTURE_PRODUCTS: CompareProduct[] = [
  { name: "Kingston", slug: "kingston" },
  { name: "Monterey", slug: "monterey" },
];

describe("CompareTable overflow affordance (cf-o0wt)", () => {
  it("renders a labelled scroll region for AT and keyboard users", () => {
    render(<CompareTable products={FIXTURE_PRODUCTS} slugs={["kingston", "monterey"]} />);
    // role="region" + aria-label makes the scroll container announce as
    // a navigable landmark; tabIndex=0 puts it in the tab order so the
    // user can arrow-scroll horizontally without a pointing device.
    const region = screen.getByRole("region", {
      name: /compare table.*scroll horizontally/i,
    });
    expect(region).toBeInTheDocument();
    expect(region.tabIndex).toBe(0);
  });

  it("places overflow-x-auto on the scroll region (not the outer wrapper) so the gradient mask doesn't scroll with the table", () => {
    const { container } = render(
      <CompareTable products={FIXTURE_PRODUCTS} slugs={["kingston", "monterey"]} />,
    );
    const scrollRegion = container.querySelector('[data-slot="compare-table-scroll"]');
    expect(scrollRegion).not.toBeNull();
    expect(scrollRegion?.className).toContain("overflow-x-auto");
  });

  it("renders a right-edge gradient mask that is aria-hidden + pointer-events-none", () => {
    const { container } = render(
      <CompareTable products={FIXTURE_PRODUCTS} slugs={["kingston", "monterey"]} />,
    );
    const fade = container.querySelector('[data-slot="compare-table-fade"]');
    expect(fade).not.toBeNull();
    // Aria-hidden so screen readers don't announce a decorative gradient;
    // pointer-events-none so a tap on the rightmost column isn't stolen
    // by the overlay.
    expect(fade?.getAttribute("aria-hidden")).toBe("true");
    expect(fade?.className).toContain("pointer-events-none");
    // Anchored to the right edge of the scroll-region container.
    expect(fade?.className).toContain("right-0");
    expect(fade?.className).toContain("bg-gradient-to-l");
  });

  it("preserves the existing data-slot + data-product-count attributes (selector contract)", () => {
    const { container } = render(
      <CompareTable products={FIXTURE_PRODUCTS} slugs={["kingston", "monterey"]} />,
    );
    const root = container.querySelector('[data-slot="compare-table"]');
    expect(root).not.toBeNull();
    expect(root?.getAttribute("data-product-count")).toBe("2");
  });
});
