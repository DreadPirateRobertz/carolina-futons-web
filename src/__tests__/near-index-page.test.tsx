import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import NearIndexPage, { metadata } from "@/app/near/page";
import { SEO_CITIES } from "@/lib/seo/cities";

describe("NearIndexPage — metadata", () => {
  it("has a title containing 'Carolina Futons'", () => {
    expect(String(metadata.title)).toContain("Carolina Futons");
  });

  it("has a description mentioning key cities", () => {
    expect(String(metadata.description)).toMatch(/Asheville|Charlotte|Carolinas/i);
  });

  it("has a self-canonical at /near", () => {
    expect(metadata.alternates?.canonical).toBe("/near");
  });

  it("has openGraph with images", () => {
    expect(metadata.openGraph?.images).toBeDefined();
  });

  it("has openGraph.type = 'website'", () => {
    expect(metadata.openGraph?.type).toBe("website");
  });
});

describe("NearIndexPage — rendering", () => {
  it("renders a link for every SEO city", () => {
    const { container } = render(<NearIndexPage />);
    for (const city of SEO_CITIES) {
      const link = container.querySelector(`a[href="/near/${city.slug}"]`);
      expect(link).not.toBeNull();
    }
  });

  it("renders all 8 cities", () => {
    const { container } = render(<NearIndexPage />);
    const cityLinks = container.querySelectorAll('a[href^="/near/"]');
    expect(cityLinks.length).toBe(SEO_CITIES.length);
  });

  it("renders the main h1 heading", () => {
    render(<NearIndexPage />);
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("includes business phone link", () => {
    const { container } = render(<NearIndexPage />);
    const phoneLink = container.querySelector('a[href^="tel:"]');
    expect(phoneLink).not.toBeNull();
  });
});
