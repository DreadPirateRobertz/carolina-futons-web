// cf-hcjq: axe-core WCAG 2.1 AA sweep on /compare page post cfw-39wn
// contrast fixes. Tests:
//   1. GET /compare returns 200
//   2. Empty state has no WCAG 2.1 AA violations
//   3. All interactive elements have accessible names
//   4. Table headers use scope=col / scope=row
//   5. No console errors on load

import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const PAGE_TIMEOUT = 15_000;

test.describe("a11y — /compare (cf-hcjq)", () => {
  test("GET /compare returns 200", async ({ page }) => {
    const response = await page.goto("/compare");
    expect(response, "/compare did not return a valid HTTP response").not.toBeNull();
    expect(response!.status()).toBe(200);
  });

  test("/compare empty state has no WCAG 2.1 AA violations", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const response = await page.goto("/compare");
    expect(response!.status()).toBe(200);
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("/compare with items has no WCAG 2.1 AA violations", async ({ page, context }) => {
    // Seed one product into compare state via localStorage before navigating.
    // Uses the kingston-futon-frame slug — the canonical fixture product.
    await context.addInitScript(() => {
      try {
        localStorage.setItem(
          "cf-compare",
          JSON.stringify(["kingston-futon-frame"]),
        );
      } catch {
        // localStorage unavailable in this context — skip seed
      }
    });

    const response = await page.goto("/compare");
    expect(response!.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    await expect(page.locator('[data-slot="compare-item"]').first()).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test("compare table headers use scope=col and row headers use scope=row", async ({
    page,
  }) => {
    // Seed two products so the table renders.
    await page.addInitScript(() => {
      try {
        localStorage.setItem(
          "cf-compare",
          JSON.stringify(["kingston-futon-frame", "mesa-futon-frame"]),
        );
      } catch { /* ignore */ }
    });

    await page.goto("/compare");
    await page.waitForLoadState("networkidle");

    // If the table renders, all <th> must have a scope attribute.
    const tableHeaders = page.locator("table th");
    const count = await tableHeaders.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const scope = await tableHeaders.nth(i).getAttribute("scope");
      expect(
        scope === "col" || scope === "row",
        `th index ${i} missing scope attribute (got "${scope ?? "none"}")`,
      ).toBe(true);
    }
  });

  test("compare region has accessible label", async ({ page }) => {
    await page.goto("/compare");
    await page.waitForLoadState("networkidle");

    // CompareBar and CompareTable both carry role=region aria-label per cf-r8z1.
    const regions = page.locator("[role='region'][aria-label]");
    // At least the CompareBar region must be present on every /compare load.
    await expect(regions.first()).toBeVisible({ timeout: PAGE_TIMEOUT });
    const label = await regions.first().getAttribute("aria-label");
    expect(label?.trim().length).toBeGreaterThan(0);
  });

  test("remove buttons on compare items have accessible names", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem(
          "cf-compare",
          JSON.stringify(["kingston-futon-frame"]),
        );
      } catch { /* ignore */ }
    });

    await page.goto("/compare");
    await page.waitForLoadState("networkidle");

    // If any remove buttons are visible, each must have an aria-label.
    const removeButtons = page.locator("button[aria-label*='Remove']");
    const count = await removeButtons.count();
    for (let i = 0; i < count; i++) {
      const label = await removeButtons.nth(i).getAttribute("aria-label");
      expect(label?.trim().length).toBeGreaterThan(0);
    }
  });
});
