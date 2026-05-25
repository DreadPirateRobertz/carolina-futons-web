/**
 * cf-i1fq: /near/[city] golden path — verify FurnitureStore JSON-LD + city page renders.
 *
 * After cf-hrwm (PR #1074) added LocalBusiness JSON-LD to the /near index page,
 * this spec verifies the /near/[city-slug] pages render correctly and embed
 * valid FurnitureStore schema.org JSON-LD (FurnitureStore ⊂ LocalBusiness) with
 * the correct business name, address, and areaServed fields.
 *
 * Covered cities: asheville (flagship market), hendersonville (store location).
 */

import { test, expect, type ConsoleMessage } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGE_TIMEOUT = 20_000;
const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const NEAR_CITIES = [
  { slug: "asheville", name: "Asheville", state: "NC" },
  { slug: "hendersonville", name: "Hendersonville", state: "NC" },
] as const;

for (const city of NEAR_CITIES) {
  test.describe(`/near/${city.slug} — cf-i1fq`, () => {
    test.setTimeout(45_000);

    test(`GET /near/${city.slug} returns HTTP 200`, async ({ page }) => {
      const res = await page.goto(`/near/${city.slug}`, {
        timeout: PAGE_TIMEOUT,
      });
      expect(res?.status()).toBe(200);
    });

    test(`h1 contains city name "${city.name}"`, async ({ page }) => {
      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });
      await expect(page.getByRole("heading", { level: 1 })).toContainText(
        city.name,
        { timeout: PAGE_TIMEOUT },
      );
    });

    test(`page title contains "${city.name}" and "Carolina Futons"`, async ({
      page,
    }) => {
      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });
      await expect(page).toHaveTitle(
        new RegExp(`${city.name}.*carolina futons`, "i"),
        { timeout: PAGE_TIMEOUT },
      );
    });

    test(`FurnitureStore JSON-LD has correct name and address fields`, async ({
      page,
    }) => {
      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });

      const scripts = page.locator('script[type="application/ld+json"]');
      await expect(scripts.first()).toBeAttached({ timeout: PAGE_TIMEOUT });

      const count = await scripts.count();
      let schema: Record<string, unknown> | null = null;
      for (let i = 0; i < count; i++) {
        const content = await scripts.nth(i).textContent();
        try {
          const parsed = JSON.parse(content ?? "{}") as Record<
            string,
            unknown
          >;
          if (
            parsed["@context"] === "https://schema.org" &&
            parsed["@type"] === "FurnitureStore"
          ) {
            schema = parsed;
            break;
          }
        } catch {
          // skip non-JSON scripts
        }
      }

      expect(
        schema,
        `No FurnitureStore JSON-LD found on /near/${city.slug}`,
      ).not.toBeNull();

      // Business name must be present
      expect(typeof schema!["name"]).toBe("string");
      expect((schema!["name"] as string).toLowerCase()).toContain("carolina futons");

      // Address must have required PostalAddress fields
      const addr = schema!["address"] as Record<string, unknown> | undefined;
      expect(addr, "JSON-LD address field missing").toBeDefined();
      expect(addr!["@type"]).toBe("PostalAddress");
      expect(typeof addr!["streetAddress"]).toBe("string");
      expect(typeof addr!["addressLocality"]).toBe("string");
      expect(typeof addr!["postalCode"]).toBe("string");

      // areaServed must reference the city
      const area = schema!["areaServed"] as Record<string, unknown> | undefined;
      expect(area, "JSON-LD areaServed field missing").toBeDefined();
      expect(area!["@type"]).toBe("City");
      expect(typeof area!["name"]).toBe("string");
      expect((area!["name"] as string).toLowerCase()).toContain(
        city.name.toLowerCase(),
      );
    });

    test(`page loads with no console errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (msg: ConsoleMessage) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
      page.on("pageerror", (err: Error) => errors.push(err.message));

      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
        timeout: PAGE_TIMEOUT,
      });

      expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
    });

    test(`/near/${city.slug} has no WCAG 2.1 AA violations`, async ({
      page,
    }) => {
      await page.goto(`/near/${city.slug}`, { timeout: PAGE_TIMEOUT });
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page })
        .withTags(WCAG_AA_TAGS)
        .analyze();
      expect(results.violations).toEqual([]);
    });
  });
}
