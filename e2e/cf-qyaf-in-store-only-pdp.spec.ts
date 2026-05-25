/**
 * cf-qyaf — Mesa 1000/3000/5000 in-store-only PDP regression pin.
 *
 * Background (godfrey QA tour 2026-05-22):
 *   On https://carolina-futons-web.vercel.app/products/mesa-5000-mattress
 *   the variant-priced "$0 + no variants" combination produced a broken
 *   cart UX — disabled ATC, no price, no size picker, but the
 *   "Price locked for 14 days…" copy still rendered. Same defect class
 *   on /products/mesa-1000-mattress + /products/mesa-3000-mattress.
 *
 * Fix (Stilgar standing order): swap the cart stack for a showroom CTA
 *   when isInStoreOnly(fallbackPriceCents, variants.length) holds.
 *
 * This spec asserts the post-fix contract across both viewports and
 * all three Mesa products, plus a control assertion that Kingston
 * (a normal variant-priced product) is NOT regressed.
 *
 * Run with:
 *   BASE_URL=https://carolina-futons-web.vercel.app \
 *     npx playwright test e2e/cf-qyaf-in-store-only-pdp.spec.ts
 */

import { test, expect, type Page } from "@playwright/test";

// cfw-mjre: mesa-1000/3000/5000-mattress are production-only SKUs (real
// Wix catalog rows that hit isInStoreOnly via call-for-price.ts). They are
// NOT in src/lib/fixtures/products.ts so a fixture-mode dev server returns
// 404 for these slugs and the test can't render the CTA it expects to see.
// The Kingston control IS in fixtures and still runs unconditionally.
const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";

const MESA_SLUGS = [
  "mesa-1000-mattress",
  "mesa-3000-mattress",
  "mesa-5000-mattress",
] as const;

const CONTROL_SLUG = "kingston-futon-frame";

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

const TEL_HREF = "tel:+18282529449";
const PHONE_DISPLAY = "(828) 252-9449";

async function gotoProduct(page: Page, slug: string) {
  await page.goto(`/products/${slug}`);
  await page.getByRole("heading", { level: 1 }).waitFor({
    state: "visible",
    timeout: 15_000,
  });
}

test.describe("cf-qyaf — in-store-only PDP renders showroom CTA, no broken cart UX", () => {
  test.setTimeout(30_000);

  for (const vp of VIEWPORTS) {
    for (const slug of MESA_SLUGS) {
      test(`${slug} @ ${vp.name} ${vp.width}×${vp.height}`, async ({ page }) => {
        test.skip(
          isFixtureMode,
          "cfw-mjre: mesa-1000/3000/5000 are production-only SKUs (not in fixtures) — run against BASE_URL=https://carolina-futons-web.vercel.app",
        );
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await gotoProduct(page, slug);

        // Product name still renders normally.
        const h1 = page.getByRole("heading", { level: 1 });
        await expect(h1).toBeVisible();
        await expect(h1).not.toBeEmpty();

        // The in-store-only CTA panel is present.
        const cta = page.getByTestId("pdp-in-store-only");
        await expect(
          cta,
          `${slug} @ ${vp.name}: expected pdp-in-store-only CTA to render`,
        ).toBeVisible();

        // Tel link present + correct.
        const tel = page.getByTestId("pdp-in-store-only-tel");
        await expect(tel).toBeVisible();
        await expect(tel).toHaveAttribute("href", TEL_HREF);
        await expect(tel).toContainText(PHONE_DISPLAY);

        // Cart UX is HIDDEN (not just disabled).
        // - No Add-to-cart button anywhere on the page.
        // - No PriceLockGuarantee marketing copy.
        // - No variant-price element (the empty <p> the bare PDP would render).
        await expect(
          page.getByRole("button", { name: /^add .* to cart$/i }),
          `${slug} @ ${vp.name}: ATC button should be hidden, not disabled`,
        ).toHaveCount(0);

        await expect(
          page.locator('text="Price locked for"').first(),
          `${slug} @ ${vp.name}: PriceLockGuarantee copy should not render with no price to lock`,
        ).toHaveCount(0);

        await expect(
          page.getByTestId("variant-price"),
          `${slug} @ ${vp.name}: no variant-price element on in-store-only PDP`,
        ).toHaveCount(0);
      });
    }
  }

  // Control: Kingston (real variant-priced product) must NOT regress to the
  // in-store-only CTA. If this fails after a future refactor, the
  // isInStoreOnly() predicate has accidentally widened.
  test(`${CONTROL_SLUG} (control) renders normal PDP, NOT the in-store-only CTA`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await gotoProduct(page, CONTROL_SLUG);

    await expect(
      page.getByTestId("pdp-in-store-only"),
      "Kingston should not render the in-store-only CTA",
    ).toHaveCount(0);

    await expect(
      page.getByRole("button", { name: /^add .* to cart$/i }).first(),
      "Kingston should render at least one Add to cart button",
    ).toBeVisible();
  });
});
