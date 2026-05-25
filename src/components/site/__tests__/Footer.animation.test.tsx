import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

// cf-qyq1: Footer atmosphere contract — LivingFooterBg + LivingFooterScene
// inside site-footer-atmosphere slot, below newsletter AND copyright (very bottom).
// Replaces the old MascotFooterDivider/motion.div tests (cf-3qt.16.1).

vi.mock("@/components/site/LivingFooterBg", () => ({
  LivingFooterBg: () => <div data-testid="living-footer-bg" />,
}));

vi.mock("@/components/site/LivingFooterScene", () => ({
  LivingFooterScene: () => <div data-testid="living-footer-scene" />,
}));

vi.mock("@/components/site/NewsletterSignup", () => ({
  NewsletterSignup: () => <div data-testid="newsletter-signup" />,
}));

vi.mock("next/image", () => ({
  default: ({ alt, ...rest }: { alt: string; [key: string]: unknown }) => (
    <img alt={alt} {...(rest as Record<string, unknown>)} />
  ),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children?: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...(rest as Record<string, unknown>)}>
      {children}
    </a>
  ),
}));

import { Footer } from "@/components/site/Footer";

describe("Footer — atmosphere slot (cf-qyq1)", () => {
  it("renders the site-footer-atmosphere slot", () => {
    const { container } = render(<Footer />);
    expect(
      container.querySelector("[data-slot='site-footer-atmosphere']"),
    ).not.toBeNull();
  });

  it("LivingFooterBg renders inside the atmosphere slot", () => {
    const { container } = render(<Footer />);
    const atm = container.querySelector("[data-slot='site-footer-atmosphere']")!;
    expect(atm.querySelector("[data-testid='living-footer-bg']")).not.toBeNull();
  });

  it("LivingFooterScene renders inside the atmosphere slot", () => {
    const { container } = render(<Footer />);
    const atm = container.querySelector("[data-slot='site-footer-atmosphere']")!;
    expect(atm.querySelector("[data-testid='living-footer-scene']")).not.toBeNull();
  });

  it("atmosphere slot is below the newsletter section in DOM order", () => {
    const { container } = render(<Footer />);
    const newsletter = container.querySelector("[data-slot='site-footer-newsletter']")!;
    const atm = container.querySelector("[data-slot='site-footer-atmosphere']")!;
    expect(
      newsletter.compareDocumentPosition(atm) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("atmosphere section is below copyright strip (last element in footer)", () => {
    const { container } = render(<Footer />);
    const atm = container.querySelector("[data-slot='site-footer-atmosphere']")!;
    const bottom = container.querySelector("[data-slot='site-footer-bottom']")!;
    expect(
      bottom.compareDocumentPosition(atm) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
