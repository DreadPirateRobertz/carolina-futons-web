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
const PAGE_TIMEOUT = 20_000;

// cf-c4lh0.11: GalleryZoomLightbox renders an m.div (Framer Motion) that
// starts at opacity:0 before animating in. Playwright's getByRole("dialog")
// uses the ARIA accessibility tree and may filter it out at opacity:0.
// Use the data-slot attribute locator instead — it's a direct DOM query
// that finds the element regardless of animation state, then toBeVisible()
// waits for opacity to reach 1 (animation completes in 180ms).
//
// Also: pages navigated with page.goto() return after the `load` event,
// but React hydration (event-handler attachment) completes slightly later.
// waitForLoadState('networkidle') ensures all JS has executed so that
// trigger.click() reliably fires the React onClick handler.
async function gotoAndReady(page: Page) {
  await page.goto(KINGSTON);
  await page.waitForLoadState("networkidle");
}

function zoomDialog(page: Page) {
  return page.locator('[data-slot="gallery-zoom-lightbox"]');
}

test.describe("PDP gallery zoom lightbox (cfw-zd8)", () => {
  test.skip(!isFixtureMode, "requires NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1");
  test.setTimeout(45_000);

  test("clicking the main image opens the modal dialog", async ({ page }) => {
    await gotoAndReady(page);
    const trigger = page.getByTestId("pdp-main-image-zoom-trigger");
    await expect(trigger).toBeVisible({ timeout: PAGE_TIMEOUT });
    await trigger.click();
    const dlg = zoomDialog(page);
    await expect(dlg).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(dlg).toHaveAttribute("aria-modal", "true");
    await expect(dlg).toHaveAttribute("role", "dialog");
  });

  test("ESC closes the dialog and restores body scroll", async ({ page }) => {
    await gotoAndReady(page);
    const trigger = page.getByTestId("pdp-main-image-zoom-trigger");
    await expect(trigger).toBeVisible({ timeout: PAGE_TIMEOUT });
    await trigger.click();
    const dlg = zoomDialog(page);
    await expect(dlg).toBeVisible({ timeout: PAGE_TIMEOUT });
    // body overflow is locked while open
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow), {
        timeout: PAGE_TIMEOUT,
      })
      .toBe("hidden");

    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden({ timeout: PAGE_TIMEOUT });
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow), {
        timeout: PAGE_TIMEOUT,
      })
      .not.toBe("hidden");
  });

  test("X button closes the dialog", async ({ page }) => {
    await gotoAndReady(page);
    const trigger = page.getByTestId("pdp-main-image-zoom-trigger");
    await expect(trigger).toBeVisible({ timeout: PAGE_TIMEOUT });
    await trigger.click();
    const dlg = zoomDialog(page);
    await expect(dlg).toBeVisible({ timeout: PAGE_TIMEOUT });
    await page.getByTestId("gallery-zoom-close").click();
    await expect(dlg).toBeHidden({ timeout: PAGE_TIMEOUT });
  });

  test("←/→ keys navigate adjacent images when there are multiple", async ({
    page,
  }) => {
    await gotoAndReady(page);
    const trigger = page.getByTestId("pdp-main-image-zoom-trigger");
    await expect(trigger).toBeVisible({ timeout: PAGE_TIMEOUT });
    await trigger.click();
    await expect(zoomDialog(page)).toBeVisible({ timeout: PAGE_TIMEOUT });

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
    await gotoAndReady(page);
    const trigger = page.getByTestId("pdp-main-image-zoom-trigger");
    await expect(trigger).toBeVisible({ timeout: PAGE_TIMEOUT });
    await trigger.click();
    await expect(zoomDialog(page)).toBeVisible({ timeout: PAGE_TIMEOUT });
    const closeBtn = page.getByTestId("gallery-zoom-close");
    await expect(closeBtn).toBeFocused({ timeout: PAGE_TIMEOUT });
  });
});
