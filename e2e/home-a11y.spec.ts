/**
 * cf-xqj5: Home page axe-core WCAG 2.1 AA sweep — hero + category grid.
 *
 * Context: cfw-39wn (commit 03ebb9a3) fixed footer brand text contrast
 * (#6fa5bd). cfw-hgf2 (PR #1105) merged badge flat tokens. This spec
 * pins the post-fix state so regressions are caught on the home page,
 * hero section, and category grid.
 *
 * Complements a11y-axe.spec.ts which excludes [data-slot='site-header-hero']
 * due to cfw-7q40 (hero CTA contrast). That open bead is tracked separately;
 * this spec focuses on the category grid and footer contrast fix verification.
 *
 * Coverage:
 *   HTTP        — GET / returns 200
 *   render gate — hero and category grid visible before axe scan
 *   axe-core    — WCAG 2.1 AA full scan (hero CTA excluded per cfw-7q40)
 *   alt text    — category grid card images have non-empty alt attributes
 *   console     — no JS errors on load
 *
 * Run with:
 *   npx playwright test e2e/home-a11y.spec.ts
 */

import { test, expect, type ConsoleMessage } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGE_TIMEOUT = 20_000;
const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

test.describe("Home page — WCAG 2.1 AA + a11y (cf-xqj5)", () => {
  test.setTimeout(45_000);

  test("GET / returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("hero and category grid are visible before scan (render gate)", async ({
    page,
  }) => {
    await page.goto("/", { timeout: PAGE_TIMEOUT });
    // Hero — wait for the header hero slot to be in the DOM
    await expect(
      page.locator("[data-slot='site-header-hero']"),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
    // Category grid — identified by its aria-labelledby anchor
    await expect(
      page.locator("[aria-labelledby='category-grid-heading']"),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("axe-core WCAG 2.1 AA — no violations outside tracked open beads", async ({
    page,
  }) => {
    await page.goto("/", { timeout: PAGE_TIMEOUT });
    await page.waitForLoadState("networkidle");

    // cfw-7q40 (P1 open): hero 'Shop Collection' CTA contrast 2.66 — tracked
    // separately. Exclude here consistent with a11y-axe.spec.ts. Remove
    // this exclude when cfw-7q40 lands a fix.
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .exclude("[data-slot='site-header-hero']") // cfw-7q40
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test("category grid card images have non-empty alt text", async ({ page }) => {
    await page.goto("/", { timeout: PAGE_TIMEOUT });
    await expect(
      page.locator("[aria-labelledby='category-grid-heading']"),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });

    // Each [data-slot='category-card'] wraps images with photoAlt and animalAlt.
    // Select all img elements inside the grid and assert each has non-empty alt.
    const grid = page.locator("[aria-labelledby='category-grid-heading']");
    const images = grid.locator("img");
    const count = await images.count();
    expect(count, "Category grid must contain at least one image").toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const alt = await images.nth(i).getAttribute("alt");
      expect(
        alt,
        `Category grid image[${i}] must have a non-empty alt attribute`,
      ).toBeTruthy();
    }
  });

  test("page loads with no JS console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err: Error) => errors.push(err.message));

    await page.goto("/", { timeout: PAGE_TIMEOUT });
    await page.waitForLoadState("domcontentloaded");
    await expect(
      page.locator("[aria-labelledby='category-grid-heading']"),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });
});
