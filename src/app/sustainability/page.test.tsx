import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";

vi.mock("@/lib/wix/data", () => ({
  listCollectionItems: vi.fn().mockResolvedValue([]),
}));

const mockGetSiteContent = vi.fn();
vi.mock("@/lib/cms/site-content", () => ({
  getSiteContent: (...args: unknown[]) => mockGetSiteContent(...args),
}));

vi.mock("@/components/seo/JsonLd", () => ({
  JsonLd: () => null,
}));

import SustainabilityPage, { metadata } from "./page";

beforeEach(() => {
  mockGetSiteContent.mockReset();
  mockGetSiteContent.mockImplementation(async (_key: unknown, fallback: unknown) => fallback);
});

afterEach(() => cleanup());

// /sustainability ports the Wix Sustainability page to cfw. AC: hero +
// 3+ story rows. These tests pin the AC contract — heading present,
// metadata SEO-safe, and at least three story rows visible — so a future
// CMS-swap doesn't silently regress to a blank brand page.
describe("SustainabilityPage — smoke", () => {
  it("exports metadata.title containing 'Sustainability' for the /sustainability tab/SEO", () => {
    expect(typeof metadata.title).toBe("string");
    expect(metadata.title as string).toMatch(/Sustainability/i);
  });

  it("renders an h1 with the hero heading", async () => {
    render(await SustainabilityPage());
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toMatch(/cares for the planet/i);
  });

  it("renders at least 3 story rows under the 'How we build it' section", async () => {
    render(await SustainabilityPage());
    const storiesSection = screen.getByRole("region", { name: /how we build it/i });
    const rows = within(storiesSection).getAllByRole("listitem");
    expect(rows.length).toBeGreaterThanOrEqual(3);
  });

  it("renders the certifications block with FSC, GREENGUARD, and CertiPUR-US", async () => {
    render(await SustainabilityPage());
    expect(screen.queryAllByText(/FSC Certified/i).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/GREENGUARD Gold/i).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(/CertiPUR-US/i).length).toBeGreaterThan(0);
  });

  it("renders a trade-in CTA pointing to /contact", async () => {
    render(await SustainabilityPage());
    const cta = screen.getByRole("link", { name: /ask about trade-in/i });
    expect(cta.getAttribute("href")).toBe("/contact");
  });

  it("renders 6 material card images — no blank sand placeholders (cf-q7lm)", async () => {
    const { container } = render(await SustainabilityPage());
    const materialsSection = container.querySelector('[data-slot="materials-repeater"]');
    expect(materialsSection).not.toBeNull();
    // All 6 fallback cards must have an <img> — no sand-placeholder divs.
    const imgs = materialsSection!.querySelectorAll("img");
    expect(imgs.length).toBe(6);
    // Every image must have a non-empty src and alt.
    for (const img of imgs) {
      expect(img.getAttribute("src")).toBeTruthy();
      expect(img.getAttribute("alt")).toBeTruthy();
    }
  });
});
