import { test, expect } from "@playwright/test";

const PAGE_TIMEOUT = 20_000;

// /near index page —————————————————————————————————————————————————————————

test.describe("/near index page", () => {
  test.setTimeout(35_000);

  test("GET /near returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/near", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 is present and mentions 'Near You'", async ({ page }) => {
    await page.goto("/near", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Near You",
      { timeout: PAGE_TIMEOUT },
    );
  });

  test("renders 8 city cards", async ({ page }) => {
    await page.goto("/near", { timeout: PAGE_TIMEOUT });
    // Scoped to main to exclude any nav/footer lists
    const cards = page.locator("main ul > li");
    await expect(cards).toHaveCount(8, { timeout: PAGE_TIMEOUT });
  });

  test("JSON-LD LocalBusiness script is in the DOM", async ({ page }) => {
    await page.goto("/near", { timeout: PAGE_TIMEOUT });
    const script = page.locator(
      'script#jsonld-near-localbusiness[type="application/ld+json"]',
    );
    await expect(script).toBeAttached({ timeout: PAGE_TIMEOUT });
    const content = await script.textContent();
    const schema = JSON.parse(content ?? "{}");
    expect(schema["@type"]).toMatch(/LocalBusiness|FurnitureStore|Store/);
    expect(schema["@context"]).toBe("https://schema.org");
  });

  test("canonical meta points to /near", async ({ page }) => {
    await page.goto("/near", { timeout: PAGE_TIMEOUT });
    const canonical = page.locator('link[rel="canonical"]');
    await expect(canonical).toBeAttached({ timeout: PAGE_TIMEOUT });
    const href = await canonical.getAttribute("href");
    expect(href).toMatch(/\/near$/);
  });
});

// /near/[city] pages ———————————————————————————————————————————————————————

const CITY_PAGES = [
  { slug: "hendersonville", name: "Hendersonville", state: "NC" },
  { slug: "asheville",      name: "Asheville",      state: "NC" },
  { slug: "charlotte",      name: "Charlotte",      state: "NC" },
  { slug: "raleigh",        name: "Raleigh",        state: "NC" },
  { slug: "greensboro",     name: "Greensboro",     state: "NC" },
  { slug: "greenville",     name: "Greenville",     state: "SC" },
  { slug: "spartanburg",    name: "Spartanburg",    state: "SC" },
  { slug: "columbia",       name: "Columbia",       state: "SC" },
] as const;

for (const city of CITY_PAGES) {
  test.describe(`/near/${city.slug}`, () => {
    test.setTimeout(35_000);

    test(`GET /near/${city.slug} returns HTTP 200 (no 404)`, async ({
      page,
    }) => {
      const res = await page.goto(`/near/${city.slug}`, {
        timeout: PAGE_TIMEOUT,
      });
      expect(res?.status()).toBe(200);
    });

    test(`h1 contains the city name "${city.name}"`, async ({ page }) => {
      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });
      await expect(page.getByRole("heading", { level: 1 })).toContainText(
        city.name,
        { timeout: PAGE_TIMEOUT },
      );
    });

    // cf-2gbnk: page title regression guard
    test(`page title contains city name and brand (cf-2gbnk)`, async ({ page }) => {
      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });
      await expect(page).toHaveTitle(
        new RegExp(`near.*${city.name}|${city.name}.*carolina futons`, "i"),
        { timeout: PAGE_TIMEOUT },
      );
    });

    test(`JSON-LD FurnitureStore script is in the DOM`, async ({ page }) => {
      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });
      const scripts = page.locator('script[type="application/ld+json"]');
      const count = await scripts.count();
      expect(count).toBeGreaterThanOrEqual(1);

      let found = false;
      for (let i = 0; i < count; i++) {
        const content = await scripts.nth(i).textContent();
        try {
          const schema = JSON.parse(content ?? "{}");
          if (
            schema["@context"] === "https://schema.org" &&
            schema["@type"] === "FurnitureStore"
          ) {
            found = true;
            break;
          }
        } catch {
          // skip non-JSON scripts
        }
      }
      expect(found, `No FurnitureStore JSON-LD found on /near/${city.slug}`).toBe(
        true,
      );
    });

    test(`canonical link tag is present and contains /near/${city.slug}`, async ({
      page,
    }) => {
      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });
      const canonical = page.locator('link[rel="canonical"]');
      await expect(canonical).toBeAttached({ timeout: PAGE_TIMEOUT });
      const href = await canonical.getAttribute("href");
      expect(href).toContain(`/near/${city.slug}`);
    });

    test(`og:url meta tag contains the city slug`, async ({ page }) => {
      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });
      const ogUrl = page.locator('meta[property="og:url"]');
      await expect(ogUrl).toBeAttached({ timeout: PAGE_TIMEOUT });
      const content = await ogUrl.getAttribute("content");
      expect(content).toContain(`/near/${city.slug}`);
    });
  });
}
