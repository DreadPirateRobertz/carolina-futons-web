import { describe, it, expect } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Convoy D — dashboard polish bundle. Two beads landed together because
// the surfaces overlap (the (member) route group):
//   • cfw-pe7 — /dashboard/* SSR was showing the home-loading skeleton
//     instead of a dashboard-shaped skeleton, caught by blaidd
//     (crew/blaidd/qa-tour-account-2026-05-22.md §cfw-pe7).
//   • cfw-bgb — /dashboard/* tabs shared the generic homepage <title>
//     because no segment in the (member) tree exported a title.

import MemberLoading from "@/app/(member)/loading";
import { metadata as overviewMeta } from "@/app/(member)/dashboard/page";
import { metadata as ordersMeta } from "@/app/(member)/dashboard/orders/page";
import { metadata as wishlistMeta } from "@/app/(member)/dashboard/wishlist/page";
import { metadata as profileMeta } from "@/app/(member)/dashboard/profile/page";
import { metadata as addressesMeta } from "@/app/(member)/dashboard/addresses/page";
import { metadata as preferencesMeta } from "@/app/(member)/dashboard/preferences/page";

afterEach(() => cleanup());

describe("cfw-pe7 — (member)/loading.tsx shows the dashboard skeleton, not home-loading", () => {
  it("renders with the dashboard-loading data-slot (NOT home-loading)", () => {
    const { container } = render(<MemberLoading />);
    const main = container.querySelector("main");
    expect(main).not.toBeNull();
    expect(main!.getAttribute("data-slot")).toBe("dashboard-loading");
    expect(main!.getAttribute("data-slot")).not.toBe("home-loading");
    // The data-testid is the regression handle blaidd's QA tour pinned
    // — keep it stable so the next sweep can grep for it.
    expect(main!.getAttribute("data-testid")).toBe("dashboard-loading");
  });

  it("announces a polite loading state for assistive tech", () => {
    const { container } = render(<MemberLoading />);
    const main = container.querySelector("main");
    expect(main!.getAttribute("aria-busy")).toBe("true");
    expect(main!.getAttribute("aria-live")).toBe("polite");
  });

  it("renders the dashboard header + 5-tab nav row + 2x2 content grid", () => {
    // The skeleton's structural shape must match DashboardShell so the
    // visual transition from skeleton → real shell is smooth. If a
    // future DashboardShell refactor changes the tab count or content
    // layout, this test prompts updating the skeleton in lockstep.
    const { container } = render(<MemberLoading />);

    expect(
      container.querySelector('header'),
      "header block matching DashboardShell",
    ).not.toBeNull();

    const tabsNav = container.querySelector(
      '[data-slot="dashboard-loading-tabs"]',
    );
    expect(tabsNav, "tab-nav skeleton row").not.toBeNull();
    // 5 tabs: Overview / Orders / Wishlist / Profile / Preferences.
    expect(tabsNav!.children).toHaveLength(5);

    const body = container.querySelector(
      '[data-slot="dashboard-loading-body"]',
    );
    expect(body, "content-body skeleton grid").not.toBeNull();
    // 4 content blocks in a 2-col grid → 2x2.
    expect(body!.children).toHaveLength(4);
  });
});

describe("cfw-bgb — every /dashboard/* tab exports its own title", () => {
  // Together with (member)/layout's title.template ("%s — Carolina
  // Futons"), each entry below becomes a tab-specific document title
  // and the cfw-bgb "every dashboard tab shares the homepage <title>"
  // gap closes. New tabs added under (member)/dashboard MUST extend
  // this matrix or the regression returns silently.
  const matrix: Array<[label: string, meta: { title?: unknown }, expectedTitle: string]> = [
    ["overview (/dashboard)", overviewMeta, "Overview"],
    ["orders (/dashboard/orders)", ordersMeta, "Orders"],
    ["wishlist (/dashboard/wishlist)", wishlistMeta, "Wishlist"],
    ["profile (/dashboard/profile)", profileMeta, "Profile"],
    ["addresses (/dashboard/addresses)", addressesMeta, "Addresses"],
    ["preferences (/dashboard/preferences)", preferencesMeta, "Preferences"],
  ];

  for (const [label, meta, expected] of matrix) {
    it(`${label} exports title = "${expected}"`, () => {
      expect(meta.title).toBe(expected);
    });
  }

  it("none of the tab titles are objects with their own template — that's the layout's job", () => {
    // A tab-level `title: { template: ... }` would override the layout's
    // template instead of composing with it. The convention is plain
    // strings here; the layout owns the composition.
    for (const [, meta] of matrix) {
      expect(typeof meta.title).toBe("string");
    }
  });
});
