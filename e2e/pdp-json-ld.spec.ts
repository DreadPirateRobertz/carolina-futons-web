import { test, expect, type ConsoleMessage } from "@playwright/test";

const PAGE_TIMEOUT = 20_000;
const PDP_SLUG = "kingston-futon-frame";
const PDP_PATH = `/products/${PDP_SLUG}`;

test.describe("Kingston PDP — Product JSON-LD", () => {
  test.setTimeout(35_000);

  test("GET /products/kingston-futon-frame returns HTTP 200", async ({
    page,
  }) => {
    const res = await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("script#jsonld-product is present and parses as valid JSON", async ({
    page,
  }) => {
    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    const script = page.locator(
      'script#jsonld-product[type="application/ld+json"]',
    );
    await expect(script).toBeAttached({ timeout: PAGE_TIMEOUT });
    const raw = await script.textContent();
    expect(() => JSON.parse(raw ?? "")).not.toThrow();
  });

  test('@type is "Product" and @context is schema.org', async ({ page }) => {
    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    const script = page.locator(
      'script#jsonld-product[type="application/ld+json"]',
    );
    await expect(script).toBeAttached({ timeout: PAGE_TIMEOUT });
    const schema = JSON.parse((await script.textContent()) ?? "{}");
    expect(schema["@type"]).toBe("Product");
    expect(schema["@context"]).toBe("https://schema.org");
  });

  test("name and description are non-empty strings", async ({ page }) => {
    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    const script = page.locator(
      'script#jsonld-product[type="application/ld+json"]',
    );
    await expect(script).toBeAttached({ timeout: PAGE_TIMEOUT });
    const schema = JSON.parse((await script.textContent()) ?? "{}");
    expect(typeof schema.name).toBe("string");
    expect((schema.name as string).trim().length).toBeGreaterThan(0);
    expect(typeof schema.description).toBe("string");
    expect((schema.description as string).trim().length).toBeGreaterThan(0);
  });

  test("sku is non-empty and brand is a Brand object", async ({ page }) => {
    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    const script = page.locator(
      'script#jsonld-product[type="application/ld+json"]',
    );
    await expect(script).toBeAttached({ timeout: PAGE_TIMEOUT });
    const schema = JSON.parse((await script.textContent()) ?? "{}");
    expect(typeof schema.sku).toBe("string");
    expect((schema.sku as string).trim().length).toBeGreaterThan(0);
    expect(schema.brand).toBeDefined();
    expect(schema.brand?.["@type"]).toBe("Brand");
    expect(typeof schema.brand?.name).toBe("string");
    expect((schema.brand.name as string).trim().length).toBeGreaterThan(0);
  });

  test("offers is a valid Offer with priceCurrency USD", async ({ page }) => {
    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    const script = page.locator(
      'script#jsonld-product[type="application/ld+json"]',
    );
    await expect(script).toBeAttached({ timeout: PAGE_TIMEOUT });
    const schema = JSON.parse((await script.textContent()) ?? "{}");
    const offer = schema.offers;
    expect(offer?.["@type"]).toBe("Offer");
    expect(offer?.priceCurrency).toBe("USD");
    // Either a price (online) or availability=InStoreOnly must be present
    const hasPrice = typeof offer?.price === "string" && offer.price.length > 0;
    const isInStoreOnly =
      typeof offer?.availability === "string" &&
      offer.availability.includes("InStoreOnly");
    expect(
      hasPrice || isInStoreOnly,
      "Offer must have a price or InStoreOnly availability",
    ).toBe(true);
  });

  test("page loads with no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err: Error) => errors.push(err.message));

    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });
});
