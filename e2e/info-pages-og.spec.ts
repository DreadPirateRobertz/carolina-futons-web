// cf-wm5u: post cf-bfpw og:image sweep verification + smoke for /blog, /press, /near.
//
// WHY a dedicated spec instead of appending to near-pages.spec.ts:
//   near-pages.spec.ts owns /near navigation + JSON-LD + city pages.
//   This spec owns the og:image meta assertion across the three info pages
//   that were covered by the cf-bfpw sweep (PR #1091). Keeping them
//   together makes it easy to extend the list when new info pages ship.
//
// ASSERTIONS per page:
//   1. GET returns HTTP 200
//   2. h1 visible with correct text
//   3. og:image meta tag present and non-empty (cf-bfpw sweep landed)
//   4. No console errors or uncaught JS exceptions
//   5. WCAG 2.1 AA axe-core scan passes

import { test, expect, type ConsoleMessage } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGE_TIMEOUT = 20_000;

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

const INFO_PAGES = [
  { path: "/blog", h1: "Notes from the Showroom" },
  { path: "/press", h1: "Press & Media" },
  { path: "/near", h1: "Near You" },
] as const;

for (const { path, h1 } of INFO_PAGES) {
  test.describe(`${path} — og:image smoke (cf-wm5u)`, () => {
    test.setTimeout(45_000);

    test(`GET ${path} returns HTTP 200`, async ({ page }) => {
      const res = await page.goto(path, { timeout: PAGE_TIMEOUT });
      expect(res?.status()).toBe(200);
    });

    test(`h1 contains "${h1}"`, async ({ page }) => {
      await page.goto(path, { timeout: PAGE_TIMEOUT });
      await expect(page.getByRole("heading", { level: 1 })).toContainText(
        h1,
        { timeout: PAGE_TIMEOUT },
      );
    });

    test(`og:image meta tag is present and non-empty`, async ({ page }) => {
      await page.goto(path, { timeout: PAGE_TIMEOUT });
      const ogImage = page.locator('meta[property="og:image"]');
      await expect(ogImage).toBeAttached({ timeout: PAGE_TIMEOUT });
      const content = await ogImage.getAttribute("content");
      expect(content, `og:image content on ${path} should not be empty`).toBeTruthy();
    });

    test(`no console errors on ${path}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (msg: ConsoleMessage) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
      page.on("pageerror", (err: Error) => errors.push(err.message));

      await page.goto(path, { timeout: PAGE_TIMEOUT });
      await page.getByRole("heading", { level: 1 }).waitFor({
        state: "visible",
        timeout: PAGE_TIMEOUT,
      });

      expect(errors, `Console errors on ${path}: ${errors.join("; ")}`).toHaveLength(0);
    });

    test(`WCAG 2.1 AA axe-core scan passes on ${path}`, async ({ page }) => {
      await page.goto(path, { timeout: PAGE_TIMEOUT });
      await page.waitForLoadState("networkidle");

      const results = await new AxeBuilder({ page })
        .withTags(WCAG_AA_TAGS)
        .analyze();

      expect(
        results.violations,
        `axe violations on ${path}:\n${JSON.stringify(results.violations, null, 2)}`,
      ).toEqual([]);
    });
  });
}
