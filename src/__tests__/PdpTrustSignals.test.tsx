import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { PdpTrustSignals } from "@/components/product/PdpTrustSignals";

// cf-12rx: compact trust-signal icon row between ATC button and delivery
// estimator on standard PDPs. Not shown on in-store-only products (those
// render ShowroomCta in place of the full buy-box stack).
describe("PdpTrustSignals", () => {
  it("renders the pdp-trust-signals slot", () => {
    const { container } = render(<PdpTrustSignals />);
    expect(container.querySelector("[data-slot='pdp-trust-signals']")).not.toBeNull();
  });

  it("renders ≥2 trust signal items (bead acceptance criterion)", () => {
    render(<PdpTrustSignals />);
    const items = screen.getAllByRole("listitem");
    expect(items.length).toBeGreaterThanOrEqual(2);
  });

  it("includes warranty signal", () => {
    render(<PdpTrustSignals />);
    expect(screen.getByTestId("trust-warranty")).toBeTruthy();
    expect(screen.getByTestId("trust-warranty").textContent).toContain("warranty");
  });

  it("includes delivery signal", () => {
    render(<PdpTrustSignals />);
    expect(screen.getByTestId("trust-delivery")).toBeTruthy();
    expect(screen.getByTestId("trust-delivery").textContent).toContain("delivery");
  });

  it("includes shipping signal", () => {
    render(<PdpTrustSignals />);
    expect(screen.getByTestId("trust-shipping")).toBeTruthy();
  });

  it("icons are aria-hidden (decorative)", () => {
    const { container } = render(<PdpTrustSignals />);
    const icons = container.querySelectorAll("svg");
    for (const icon of icons) {
      expect(icon.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("list has accessible label", () => {
    render(<PdpTrustSignals />);
    expect(screen.getByRole("list", { name: /purchase guarantees/i })).toBeTruthy();
  });
});
