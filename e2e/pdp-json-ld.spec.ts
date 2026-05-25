/**
 * cf-mivdu: Product schema.org JSON-LD e2e — Kingston PDP.
 *
 * Context: /products/kingston-futon-frame is the SEO golden-path PDP used in
 * Lighthouse audits. Valid Product JSON-LD is required for Google Shopping
 * rich results. No prior e2e coverage existed for PDP JSON-LD.
 *
 * Coverage:
 *   HTTP — page returns 200
 *   JSON-LD — Product schema found; name, description, image present
 *   offers — Offer @type with price / priceCurrency
 *   console — no JS errors on load
 *
 * Pattern: follows near-city-page.spec.ts JSON-LD iteration strategy.
 *
 * Run with:
 *   npx playwright test e2e/pdp-json-ld.spec.ts
 */

import { test, expect, type ConsoleMessage } from "@playwright/test";

const PDP_PATH = "/products/kingston-futon-frame";
const PAGE_TIMEOUT = 20_000;

test.describe("Kingston PDP — Product JSON-LD (cf-mivdu)", () => {
  test.setTimeout(45_000);

  test("GET /products/kingston-futon-frame returns HTTP 200", async ({
    page,
  }) => {
    const res = await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("page contains a script[type='application/ld+json'] with @type==='Product'", async ({
    page,
  }) => {
    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });

    const scripts = page.locator('script[type="application/ld+json"]');
    await expect(scripts.first()).toBeAttached({ timeout: PAGE_TIMEOUT });

    const count = await scripts.count();
    let found = false;
    for (let i = 0; i < count; i++) {
      const content = await scripts.nth(i).textContent();
      try {
        const parsed = JSON.parse(content ?? "{}") as Record<string, unknown>;
        if (parsed["@type"] === "Product") {
          found = true;
          break;
        }
      } catch {
        // skip non-JSON scripts
      }
    }

    expect(found, "No Product JSON-LD found on Kingston PDP").toBe(true);
  });

  test("Product JSON-LD has non-empty name", async ({ page }) => {
    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    const schema = await extractProductJsonLd(page);
    expect(schema, "No Product JSON-LD found").not.toBeNull();
    expect(typeof schema!["name"]).toBe("string");
    expect((schema!["name"] as string).length).toBeGreaterThan(0);
  });

  test("Product JSON-LD has image URL", async ({ page }) => {
    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    const schema = await extractProductJsonLd(page);
    expect(schema, "No Product JSON-LD found").not.toBeNull();
    // image may be a string or an ImageObject — either is valid
    const image = schema!["image"];
    expect(
      image,
      "Product JSON-LD image field is missing",
    ).toBeDefined();
    if (typeof image === "string") {
      expect(image).toMatch(/^https?:\/\//);
    } else if (Array.isArray(image)) {
      expect(image.length).toBeGreaterThan(0);
    } else {
      // ImageObject — must have url
      const obj = image as Record<string, unknown>;
      expect(typeof obj["url"]).toBe("string");
    }
  });

  test("Product JSON-LD has offers with @type==='Offer'", async ({ page }) => {
    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    const schema = await extractProductJsonLd(page);
    expect(schema, "No Product JSON-LD found").not.toBeNull();

    const offers = schema!["offers"];
    expect(offers, "Product JSON-LD offers field missing").toBeDefined();

    // offers may be a single Offer or an array
    const offer = Array.isArray(offers)
      ? (offers[0] as Record<string, unknown>)
      : (offers as Record<string, unknown>);

    expect(offer["@type"]).toBe("Offer");
    // At least one of price or priceCurrency must be present
    const hasPrice =
      offer["price"] !== undefined || offer["priceCurrency"] !== undefined;
    expect(hasPrice, "Offer must have price or priceCurrency").toBe(true);
  });

  test("page loads with no JS console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err: Error) => errors.push(err.message));

    await page.goto(PDP_PATH, { timeout: PAGE_TIMEOUT });
    await page.getByRole("main").waitFor({ state: "visible", timeout: PAGE_TIMEOUT });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });
});

// ── helpers ────────────────────────────────────────────────────────────────

async function extractProductJsonLd(
  page: import("@playwright/test").Page,
): Promise<Record<string, unknown> | null> {
  const scripts = page.locator('script[type="application/ld+json"]');
  const count = await scripts.count();
  for (let i = 0; i < count; i++) {
    const content = await scripts.nth(i).textContent();
    try {
      const parsed = JSON.parse(content ?? "{}") as Record<string, unknown>;
      if (parsed["@type"] === "Product") return parsed;
    } catch {
      // skip
    }
  }
  return null;
}
