import { afterEach, describe, it, expect } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { SocialFeeds } from "@/components/home/SocialFeeds";

// cfw-80gx — the consent placeholder's "Visit us on Instagram" link was
// inheriting the brand-pink (#E1306C) from PLATFORM_COLORS, which renders
// 4.1:1 on the placeholder's cf-sand/40 background — fails WCAG 2.1 AA
// 1.4.3 for small text. The link must use the darker AA-compliant variant
// (#C01757). PLATFORM_COLORS stays untouched so the placeholder's top
// border accent remains brand-bright (decorative, no contrast contract).
//
// Default DOM has no cf_consent cookie, so SocialFeeds renders the
// Placeholder branch by default — no extra setup required.

afterEach(cleanup);

describe("SocialFeeds — Instagram placeholder text contrast (cfw-80gx)", () => {
  it("renders the Instagram placeholder when no consent cookie is present", () => {
    render(<SocialFeeds />);
    expect(
      document.querySelector(
        "[data-slot='social-feed-placeholder-instagram']",
      ),
    ).not.toBeNull();
  });

  it("the 'Visit us on Instagram' link uses #C01757 (NOT the inaccessible #E1306C brand pink)", () => {
    render(<SocialFeeds />);
    const link = screen.getByRole("link", {
      name: /visit us on instagram/i,
    }) as HTMLAnchorElement;
    // Inline `style={{ color: ... }}` — jsdom normalizes to the rgb() form.
    expect(link.style.color).toBe("rgb(192, 23, 87)"); // #C01757
    expect(link.style.color).not.toBe("rgb(225, 48, 108)"); // #E1306C
  });
});
