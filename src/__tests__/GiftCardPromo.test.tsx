import { afterEach, describe, it, expect } from "vitest";
import { cleanup, render } from "@testing-library/react";

import { GiftCardPromo } from "@/components/home/GiftCardPromo";

// cfw-y1j9 — a11y contrast pin. The eyebrow text ("Give the gift of sleep")
// was rendering at `text-white/50` over `bg-cf-navy` (#1e3a5f), resolving to
// a computed `#8f9caf` foreground with a contrast ratio of **4.13:1** —
// fails WCAG 2.1 AA 1.4.3 (small text needs 4.5:1). Bumping to `text-white/70`
// yields `#b8c1ce` over the same background → ~6.5:1, comfortably clears AA.
//
// We pin the class rather than measure contrast directly because (a) jsdom
// doesn't resolve Tailwind alpha-on-bg the way a real browser does, and
// (b) the failure mode is regression — a future restyle that drops back to
// `/50` (or anything below `/70`) will trip this test before axe does.

afterEach(cleanup);

describe("GiftCardPromo — eyebrow contrast (cfw-y1j9)", () => {
  it("renders the eyebrow with text-white/70 (≥4.5:1 on cf-navy), not text-white/50", () => {
    const { container } = render(<GiftCardPromo />);
    const section = container.querySelector(
      "[data-slot='gift-card-promo']",
    ) as HTMLElement | null;
    expect(section).not.toBeNull();

    // The eyebrow is the small uppercase paragraph above the heading. It's
    // the only <p> with the `uppercase` + tracking class combo, so we can
    // pin it without relying on copy.
    const eyebrow = section!.querySelector(
      "p.uppercase",
    ) as HTMLElement | null;
    expect(eyebrow).not.toBeNull();
    expect(eyebrow!.textContent).toMatch(/give the gift of sleep/i);
    expect(eyebrow!.className).toContain("text-white/70");
    expect(eyebrow!.className).not.toContain("text-white/50");
  });
});
