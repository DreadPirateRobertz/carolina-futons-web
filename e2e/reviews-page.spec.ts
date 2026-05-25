import { test, expect, type ConsoleMessage } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGE_TIMEOUT = 20_000;
const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

test.describe("/reviews page — smoke", () => {
  test.setTimeout(35_000);

  test("GET /reviews returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/reviews", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 is 'What customers say'", async ({ page }) => {
    await page.goto("/reviews", { timeout: PAGE_TIMEOUT });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(h1).toContainText(/what customers say/i);
  });

  test("page title is 'Customer Reviews — Carolina Futons'", async ({
    page,
  }) => {
    await page.goto("/reviews", { timeout: PAGE_TIMEOUT });
    await expect(page).toHaveTitle(/customer reviews.*carolina futons/i, {
      timeout: PAGE_TIMEOUT,
    });
  });

  test("review content area is visible (reviews or empty state)", async ({
    page,
  }) => {
    await page.goto("/reviews", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
    // Page renders one of two states: loaded reviews list or empty/error state.
    // Either branch means the page rendered correctly.
    const reviewFilter = page.locator('[aria-label="Filter reviews by category"]');
    const emptyState = page.locator('[data-slot="reviews-empty-state"]');
    const hasFilter = await reviewFilter.isVisible().catch(() => false);
    const hasEmpty = await emptyState.isVisible().catch(() => false);
    expect(
      hasFilter || hasEmpty,
      "Expected either review filter or empty state to be visible",
    ).toBe(true);
  });

  test("'Visit the showroom' and 'Send us a note' links present in empty state (when applicable)", async ({
    page,
  }) => {
    await page.goto("/reviews", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
    const emptyState = page.locator('[data-slot="reviews-empty-state"]');
    const isEmpty = await emptyState.isVisible().catch(() => false);
    if (isEmpty) {
      await expect(
        page.getByRole("link", { name: /visit the showroom/i }),
      ).toBeVisible({ timeout: PAGE_TIMEOUT });
      await expect(
        page.getByRole("link", { name: /send us a note/i }),
      ).toBeVisible({ timeout: PAGE_TIMEOUT });
    }
  });

  test("page loads with no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err: Error) => errors.push(err.message));

    await page.goto("/reviews", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });

  test("/reviews has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/reviews", { timeout: PAGE_TIMEOUT });
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
