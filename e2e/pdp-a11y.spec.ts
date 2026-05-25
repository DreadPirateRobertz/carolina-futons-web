/**
 * e2e/pdp-a11y.spec.ts — cf-g05i
 *
 * WCAG 2.1 AA axe-core sweep for product detail pages.
 *
 * Complements e2e/a11y-axe.spec.ts which covers the Kingston PDP as part of
 * the broad site sweep. This spec covers the remaining fixture PDPs so all
 * major product-type surfaces (futon frame, murphy bed, mattress, platform
 * bed) are regression-guarded before DNS cutover.
 *
 * Fixture mode required — non-fixture PDPs would hit the live Wix catalog
 * which is not stable in CI. Each test is independent so CI reports the
 * failing product by name.
 *
 * Exclusions policy: add a .exclude() only when the violation is in a
 * third-party widget CF does not control (Turnstile, Wix media player),
 * and only with a paired bead reference. Never exclude CF-owned markup.
 */

import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";
const PAGE_TIMEOUT = 20_000;

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

// One representative PDP per product type available in fixture mode.
// kingston-futon-frame is already covered by a11y-axe.spec.ts; included here
// too so this file is self-contained and independently runnable.
const PDP_SLUGS = [
  "kingston-futon-frame",      // flagship futon frame
  "asheville-murphy-bed",      // murphy cabinet bed
  "mesa-foam-mattress",        // mattress
  "monterey-platform-bed",     // platform bed
] as const;

test.describe("PDP WCAG 2.1 AA axe sweep (cf-g05i)", () => {
  test.skip(!isFixtureMode, "requires NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1");
  test.setTimeout(45_000);

  for (const slug of PDP_SLUGS) {
    test(`/products/${slug} has no WCAG 2.1 AA violations`, async ({ page }) => {
      // Guard: a missing fixture slug returns 404; axe on a 404 page would
      // silently pass. Assert 200 first so a slug drift fails loudly.
      const response = await page.goto(`/products/${slug}`, {
        timeout: PAGE_TIMEOUT,
      });
      expect(response, `${slug} did not return a valid HTTP response`).not.toBeNull();
      expect(response!.status(), `${slug} returned non-200`).toBe(200);

      // Wait for the product title to confirm the PDP rendered. networkidle
      // ensures client hydration (variant picker, BNPL widget, gallery) has
      // settled so axe sees the post-hydration ARIA tree.
      await page.getByRole("heading", { level: 1 }).waitFor({
        state: "visible",
        timeout: PAGE_TIMEOUT,
      });
      await page.waitForLoadState("networkidle");

      const results = await new AxeBuilder({ page })
        .withTags(WCAG_AA_TAGS)
        // Turnstile CAPTCHA is a third-party iframe CF doesn't control.
        // cf-evt4 ensures graceful degradation; the widget itself is out of scope.
        .exclude("iframe[src*='challenges.cloudflare.com']")
        .analyze();

      expect(results.violations, `${slug} axe violations`).toEqual([]);
    });
  }
});
