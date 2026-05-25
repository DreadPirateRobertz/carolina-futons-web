import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import NearIndexPage, { metadata } from "@/app/near/page";
import { SEO_CITIES } from "@/lib/seo/cities";

vi.mock("@/lib/business/showroom-hours", () => ({
  getShowroomScheduleLine: vi.fn().mockResolvedValue("Wednesday through Saturday 10am–5pm"),
}));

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
    expect((metadata.openGraph as Record<string, unknown>)?.type).toBe("website");
  });
});

describe("NearIndexPage — rendering", () => {
  it("renders a link for every SEO city", async () => {
    const { container } = render(await NearIndexPage());
    for (const city of SEO_CITIES) {
      const link = container.querySelector(`a[href="/near/${city.slug}"]`);
      expect(link).not.toBeNull();
    }
  });

  it("renders one link per city in SEO_CITIES", async () => {
    const { container } = render(await NearIndexPage());
    const cityLinks = container.querySelectorAll('a[href^="/near/"]');
    expect(cityLinks.length).toBe(SEO_CITIES.length);
  });

  it("renders the main h1 heading", async () => {
    render(await NearIndexPage());
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("includes business phone link", async () => {
    const { container } = render(await NearIndexPage());
    const phoneLink = container.querySelector('a[href^="tel:"]');
    expect(phoneLink).not.toBeNull();
  });

  it("shows 'Our location' label for Hendersonville (distance 0)", async () => {
    const { container } = render(await NearIndexPage());
    expect(container.textContent).toMatch(/Our location/);
  });

  it("emits LocalBusiness JSON-LD script tag", async () => {
    const { container } = render(await NearIndexPage());
    const script = container.querySelector('script[type="application/ld+json"]');
    expect(script).not.toBeNull();
    const parsed = JSON.parse(script!.textContent ?? "{}");
    expect(parsed["@type"]).toBe("LocalBusiness");
  });
});
