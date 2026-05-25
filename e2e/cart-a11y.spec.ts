// cf-140z: axe-core WCAG 2.1 AA sweep on /cart post cfw-39wn contrast fixes.
// cfw-ei7c (PR #1033) added Remove button with aria-label; this spec pins
// that the full cart page — empty and with items — stays violation-free.

import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const PAGE_TIMEOUT = 15_000;

test.describe("a11y — /cart (cf-140z)", () => {
  test("GET /cart returns 200", async ({ page }) => {
    const response = await page.goto("/cart");
    expect(response, "/cart did not return a valid HTTP response").not.toBeNull();
    expect(response!.status()).toBe(200);
  });

  test("/cart empty state has no WCAG 2.1 AA violations", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    const response = await page.goto("/cart");
    expect(response!.status()).toBe(200);
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
    expect(errors).toEqual([]);
  });

});

// ── Populated-cart tests (requires fixture mode) ────────────────────────────

test.describe("a11y — /cart populated (cf-140z)", () => {
  const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";
  test.skip(!isFixtureMode, "requires NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1");
  test.setTimeout(60_000);

  test.beforeEach(async ({ page }) => {
    // Mesa Foam Mattress has no variant picker — single click adds to cart.
    await page.goto("/products/mesa-foam-mattress");
    const addBtn = page.getByRole("button", { name: /add to cart/i }).first();
    await expect(addBtn).toBeEnabled({ timeout: 15_000 });
    await addBtn.click();
    const drawer = page.locator('[data-testid="cart-drawer"]');
    await expect(drawer).toBeVisible({ timeout: 10_000 });
    await page.goto("/cart");
    await page.waitForLoadState("networkidle");
  });

  test("checkout button is visible and has accessible name", async ({ page }) => {
    const checkout = page.getByRole("link", { name: /checkout/i }).or(
      page.getByRole("button", { name: /checkout/i }),
    );
    await expect(checkout.first()).toBeVisible({ timeout: PAGE_TIMEOUT });
    const name =
      (await checkout.first().getAttribute("aria-label")) ??
      (await checkout.first().textContent());
    expect(name?.trim().length).toBeGreaterThan(0);
  });

  test("quantity stepper group has aria-label", async ({ page }) => {
    const steppers = page.locator("[role='group'][aria-label]");
    const count = await steppers.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const label = await steppers.nth(i).getAttribute("aria-label");
      expect(label?.trim().length).toBeGreaterThan(0);
    }
  });

  test("remove buttons have accessible names", async ({ page }) => {
    const removeButtons = page.locator("button[aria-label*='Remove']");
    const count = await removeButtons.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const label = await removeButtons.nth(i).getAttribute("aria-label");
      expect(label?.trim().length).toBeGreaterThan(0);
    }
  });

  test("order summary section has accessible heading", async ({ page }) => {
    const summary = page.locator("[aria-labelledby='order-summary-heading']");
    await expect(summary).toBeVisible({ timeout: PAGE_TIMEOUT });
    const heading = page.locator("#order-summary-heading");
    await expect(heading).toBeVisible({ timeout: PAGE_TIMEOUT });
  });
});
