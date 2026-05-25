// cf-2ymq: pin the contrast-critical className on the "Find your perfect
// futon" CTA. The previous bg-cf-espresso token flipped to a light cream
// in dark mode (the token is documented as "heading accent on dark",
// not a button bg) — that's how the AA fail shipped. Locking the
// className matrix prevents a future refactor from regressing back to
// the flipping token.

import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { QuizCtaSection } from "@/components/home/QuizCtaSection";

describe("QuizCtaSection (cf-2ymq)", () => {
  it("renders the CTA linking to /style-quiz", () => {
    render(<QuizCtaSection />);
    const cta = screen.getByRole("link", { name: /find your perfect futon/i });
    expect(cta).toHaveAttribute("href", "/style-quiz");
  });

  it("uses a mode-stable literal espresso bg (#3a2518), not bg-cf-espresso", () => {
    // cf-2ymq: the cf-espresso token is light-cream (#f0e4d4) in dark
    // mode, turning white-on-bg-cf-espresso into ~1:1 contrast. The fix
    // pins the bg to the literal hex so it stays dark in both modes
    // (14.34:1 vs white).
    render(<QuizCtaSection />);
    const cta = screen.getByRole("link", { name: /find your perfect futon/i });
    expect(cta.className).toContain("bg-[#3a2518]");
    expect(cta.className).not.toMatch(/\bbg-cf-espresso\b/);
  });

  it("keeps text-white on the CTA (paired with the dark literal bg → AAA contrast)", () => {
    render(<QuizCtaSection />);
    const cta = screen.getByRole("link", { name: /find your perfect futon/i });
    expect(cta.className).toContain("text-white");
  });

  it("pins the hover bg + focus ring to the same literal so they don't flip in dark mode", () => {
    // Symmetric to the resting-state fix — hover and focus-visible:ring
    // also referenced cf-espresso. If only the resting state is pinned,
    // a future change could legitimately keep bg-[#3a2518] while
    // reverting hover/ring to bg-cf-espresso/80, re-introducing the
    // dark-mode hover-state fail. Lock both.
    render(<QuizCtaSection />);
    const cta = screen.getByRole("link", { name: /find your perfect futon/i });
    expect(cta.className).toContain("hover:bg-[#3a2518]/80");
    expect(cta.className).toContain("focus-visible:ring-[#3a2518]");
  });
});
