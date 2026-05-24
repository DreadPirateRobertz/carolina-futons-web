import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { PdpTrustSignals } from "@/components/product/PdpTrustSignals";
import { BUSINESS } from "@/lib/business/contact-info";

// cf-12rx: compact trust-signal icon row for the PDP buy-box stack.
// Placement: below AddToCompareButton, above PdpWhiteGlove in the non-
// inStoreOnly branch (PdpInStoreOnlyCta replaces the buy-box on those).
describe("PdpTrustSignals", () => {
  it("renders the pdp-trust-signals slot", () => {
    render(<PdpTrustSignals />);
    expect(screen.getByRole("list", { name: /purchase guarantees/i })).toHaveAttribute(
      "data-slot",
      "pdp-trust-signals",
    );
  });

  it("renders exactly 3 trust signal items", () => {
    render(<PdpTrustSignals />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("warranty signal uses BUSINESS.warrantyYears (canonical source)", () => {
    render(<PdpTrustSignals />);
    const item = screen.getByTestId("trust-warranty");
    expect(item.textContent).toContain(String(BUSINESS.warrantyYears));
    expect(item.textContent).toMatch(/warranty/i);
  });

  it("delivery signal copy is accurate (white-glove conditional on $1,500+)", () => {
    render(<PdpTrustSignals />);
    const item = screen.getByTestId("trust-delivery");
    expect(item.textContent).toMatch(/white.glove/i);
    expect(item.textContent).toMatch(/1,500|1500/);
  });

  it("experience signal references business founding", () => {
    render(<PdpTrustSignals />);
    const item = screen.getByTestId("trust-experience");
    expect(item.textContent).toMatch(/1991/);
  });

  it("icons are aria-hidden (decorative)", () => {
    const { container } = render(<PdpTrustSignals />);
    const icons = container.querySelectorAll("svg");
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("list has accessible label", () => {
    render(<PdpTrustSignals />);
    expect(screen.getByRole("list", { name: /purchase guarantees/i })).toBeInTheDocument();
  });
});
