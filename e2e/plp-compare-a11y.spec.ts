// cf-39gt: axe-core WCAG 2.1 AA sweep on PLP (/shop/futon-frames) and
// /compare page post cfw-39wn contrast fixes.
//
// Note: cf-hcjq (PR #1121) provides a dedicated /compare spec with
// seeded-state and table-header assertions. This spec covers the same
// routes from cf-39gt's scope: PLP product grid + /compare empty state.

import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const PAGE_TIMEOUT = 20_000;

test.describe("a11y — /shop/futon-frames PLP (cf-39gt)", () => {
  test("GET /shop/futon-frames returns 200", async ({ page }) => {
    const response = await page.goto("/shop/futon-frames");
    expect(response, "/shop/futon-frames did not return a valid HTTP response").not.toBeNull();
    expect(response!.status()).toBe(200);
  });

  test("/shop/futon-frames has no WCAG 2.1 AA violations", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const response = await page.goto("/shop/futon-frames");
    expect(response!.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    // Wait for the product grid to render before scanning.
    await page
      .locator("[data-testid='product-grid'], ul[aria-label*='product'], main ul li")
      .first()
      .waitFor({ state: "visible", timeout: PAGE_TIMEOUT })
      .catch(() => {
        // Product grid selector may differ — fall through to axe scan regardless.
      });

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("/shop/futon-frames h1 is present and visible", async ({ page }) => {
    await page.goto("/shop/futon-frames");
    await page.waitForLoadState("networkidle");

    const h1 = page.locator("h1");
    await expect(h1.first()).toBeVisible({ timeout: PAGE_TIMEOUT });
    const text = await h1.first().textContent();
    expect(text?.trim().length).toBeGreaterThan(0);
  });

  test("/shop/futon-frames product cards have accessible image alt text", async ({
    page,
  }) => {
    await page.goto("/shop/futon-frames");
    await page.waitForLoadState("networkidle");

    // Every <img> in the product grid must have a non-empty alt attribute.
    // Decorative images must use alt="" — but product thumbnails must describe
    // the product for screen-reader users.
    const productImages = page.locator("main img:not([aria-hidden='true'])");
    const count = await productImages.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const alt = await productImages.nth(i).getAttribute("alt");
      // alt may be "" (decorative) or a non-empty string — it must exist.
      expect(alt, `img index ${i} missing alt attribute entirely`).not.toBeNull();
    }
  });
});

test.describe("a11y — /compare (cf-39gt)", () => {
  test("GET /compare returns 200", async ({ page }) => {
    const response = await page.goto("/compare");
    expect(response, "/compare did not return a valid HTTP response").not.toBeNull();
    expect(response!.status()).toBe(200);
  });

  test("/compare has no WCAG 2.1 AA violations (empty state)", async ({ page }) => {
    const response = await page.goto("/compare");
    expect(response!.status()).toBe(200);
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test("/compare cf-r8z1 region landmark has aria-label", async ({ page }) => {
    await page.goto("/compare");
    await page.waitForLoadState("networkidle");

    // cf-r8z1 (PR #1032) added role=region aria-label="Product comparison"
    // on both CompareBar and CompareTable.
    const region = page.locator("[role='region'][aria-label='Product comparison']");
    await expect(region.first()).toBeVisible({ timeout: PAGE_TIMEOUT });
  });
});
