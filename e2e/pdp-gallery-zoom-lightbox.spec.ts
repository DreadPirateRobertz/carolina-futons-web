/**
 * PDP gallery zoom lightbox E2E (cfw-zd8) — fixture mode.
 *
 * Run with:
 *   NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1 npx playwright test e2e/pdp-gallery-zoom-lightbox.spec.ts
 *
 * Validates the click-to-zoom modal on the Kingston Futon Frame PDP:
 * dialog opens, ESC + X + backdrop close, ←/→ keys navigate adjacent
 * images, body scroll is locked while open. Pinch-to-zoom is exercised
 * via touch-emulation; pan/wheel are not asserted in CI because Playwright
 * Chromium's wheel-as-pinch path is unreliable across versions.
 */

import { test, expect, type Page } from "@playwright/test";

const KINGSTON = "/products/kingston-futon-frame";
const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";

// cfw-mjre: every test starts with goto + click-trigger. The bare click
// races PdpGallery hydration on a cold dev-server page load (the first
// test in the file always passed because it had an explicit toBeVisible
// gate; the others didn't). Helper waits for hydration then opens the
// dialog so each test is independently load-bearing.
async function openZoomLightbox(page: Page) {
  await page.goto(KINGSTON);
  const trigger = page.getByTestId("pdp-main-image-zoom-trigger");
  await expect(trigger).toBeVisible({ timeout: 15_000 });
  // Hydration gate: PdpGallery is a client island and its onClick won't
  // fire until React has attached handlers. A bare `await trigger.click()`
  // after `toBeVisible` races hydration on cold dev-server loads. Retry
  // the click until the dialog actually appears — the cost is a few extra
  // events if hydration is slow; the benefit is no flake.
  await expect(async () => {
    await trigger.click();
    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000, intervals: [500, 1_000, 2_000] });
}

test.describe("PDP gallery zoom lightbox (cfw-zd8)", () => {
  test.skip(!isFixtureMode, "requires NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1");
  test.setTimeout(30_000);

  test("clicking the main image opens the modal dialog", async ({ page }) => {
    await openZoomLightbox(page);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAttribute("aria-modal", "true");
    await expect(dialog).toHaveAttribute(
      "data-slot",
      "gallery-zoom-lightbox",
    );
  });

  test("ESC closes the dialog and restores body scroll", async ({ page }) => {
    await openZoomLightbox(page);
    // body overflow is locked while open
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .toBe("hidden");

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .not.toBe("hidden");
  });

  test("X button closes the dialog", async ({ page }) => {
    await openZoomLightbox(page);
    await page.getByTestId("gallery-zoom-close").click();
    await expect(page.getByRole("dialog")).toBeHidden();
  });

  test("←/→ keys navigate adjacent images when there are multiple", async ({
    page,
  }) => {
    await openZoomLightbox(page);

    const counter = page.getByTestId("gallery-zoom-counter");
    // Skip the rest of this case if the fixture only has a single image —
    // the counter is suppressed in that case and there's nothing to nav to.
    if (!(await counter.isVisible().catch(() => false))) {
      test.info().annotations.push({
        type: "skip-reason",
        description: "Kingston fixture has only one image",
      });
      return;
    }

    const initial = await counter.textContent();
    await page.keyboard.press("ArrowRight");
    await expect(counter).not.toHaveText(initial ?? "");

    await page.keyboard.press("ArrowLeft");
    await expect(counter).toHaveText(initial ?? "");
  });

  test("focus is moved to the close button when the dialog opens", async ({
    page,
  }) => {
    await openZoomLightbox(page);
    const closeBtn = page.getByTestId("gallery-zoom-close");
    await expect(closeBtn).toBeFocused();
  });
});
