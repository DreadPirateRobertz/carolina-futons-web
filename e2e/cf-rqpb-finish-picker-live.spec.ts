/**
 * cf-rqpb — PDP finish-picker live-catalog contract
 *
 * Background:
 * Stilgar observed that picking a Finish/Frame-Color on a live PDP did not
 * swap the main gallery image. Diagnosis was two-front:
 *
 *   (1) DATA — staging Wix had NO choice-level media attached to
 *       productOptions[*].choices[*].media on the affected products. melania
 *       re-applied choice media via POST /products/{id}/media on 26
 *       products (Kingston verified end-to-end on cfw preview).
 *
 *   (2) CODE — already correct as of cfw-88r / cfw-1nm:
 *       src/lib/product/variant-selection.ts:152 getSelectedImageUrl() reads
 *       productOptions[*].choices[*].media.mainMedia.image.url first, then
 *       falls back to mediaItems title/altText match, then variant-level
 *       media, then product fallback. This spec locks the choice-media path.
 *
 * Scope (per overseer): Playwright e2e only — lock the contract on the LIVE
 * catalog. The fixture-mode equivalent already exists at
 * e2e/pdp-variant-selection.spec.ts (cfw-1nm test 1) and does not re-run.
 *
 * ── Fallback products (LIVE source-media gap) ──────────────────────────────
 * These products still use a single image across finishes because the
 * source-media gap in Wix has not been closed. getSelectedImageUrl() falls
 * through to the variant-level / product fallback path and the main image
 * src does not change on finish selection. This is expected behavior until
 * the source media is supplied — do NOT add image-swap assertions for them.
 *
 *   • san-sebastian  (single image across finishes)
 *   • northern-exposure  (single image across finishes)
 *   • tamarind  (single image across finishes)
 *
 * Run modes:
 *   Live (cfw preview / prod):
 *     BASE_URL=https://<preview-or-prod-host> npx playwright test \
 *       e2e/cf-rqpb-finish-picker-live.spec.ts
 *
 *   This spec is auto-skipped against localhost and in fixture mode, because
 *   the choice-media contract is meaningless without real Wix data.
 */

import { test, expect } from "@playwright/test";

const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";
const isLiveRun =
  !isFixtureMode &&
  process.env.BASE_URL !== undefined &&
  process.env.BASE_URL !== "http://localhost:3000";

// Kingston is the overseer-verified product end-to-end on cfw preview.
const KINGSTON_SLUG = "kingston-futon-frame";
const KINGSTON_OPTION_NAME = "Frame Color";
const KINGSTON_OTHER_CHOICE = "Espresso"; // non-default — default is "Natural"

// Second product locks the contract beyond Kingston. Defaults to a verified-
// real frame slug from the cfw-75v featured-row pick; overridable via env so
// operators can target any of the 26 re-applied products without code change.
const SECOND_SLUG =
  process.env.E2E_RQPB_SECOND_PRODUCT_SLUG ?? "asheville-futon-frame";
const SECOND_OPTION_NAME =
  process.env.E2E_RQPB_SECOND_PRODUCT_OPTION ?? "Frame Color";
// Overseer / operator supplies the non-default choice value; tests skip if
// the env override is absent for products with unknown choice labels.
const SECOND_OTHER_CHOICE = process.env.E2E_RQPB_SECOND_PRODUCT_CHOICE;

test.describe("cf-rqpb PDP finish picker — live choice.media contract", () => {
  test.skip(
    !isLiveRun,
    "live-catalog only — set BASE_URL=https://<preview-or-prod-host>",
  );
  test.setTimeout(45_000);

  test("(1) Kingston: picking a non-default Frame Color swaps the main image src", async ({
    page,
  }) => {
    await page.goto(`/products/${KINGSTON_SLUG}`);
    const mainImg = page.getByTestId("pdp-main-image").first();
    await expect(mainImg).toBeVisible({ timeout: 15_000 });

    const initialSrc = await mainImg.getAttribute("src");
    expect(initialSrc, "PDP main image must have a src on load").toBeTruthy();

    await page
      .getByRole("radio", {
        name: new RegExp(`${KINGSTON_OPTION_NAME}: ${KINGSTON_OTHER_CHOICE}`, "i"),
      })
      .click();

    // Allow for view-transition / framer crossfade.
    await expect
      .poll(async () => mainImg.getAttribute("src"), { timeout: 8_000 })
      .not.toBe(initialSrc);
  });

  test("(2) Second product: picking a non-default finish swaps the main image src", async ({
    page,
  }) => {
    test.skip(
      !SECOND_OTHER_CHOICE,
      `set E2E_RQPB_SECOND_PRODUCT_CHOICE to the non-default ${SECOND_OPTION_NAME} value on /${SECOND_SLUG} (defaults to ${SECOND_SLUG}; override slug+option+choice via E2E_RQPB_SECOND_PRODUCT_* env vars)`,
    );

    await page.goto(`/products/${SECOND_SLUG}`);
    const mainImg = page.getByTestId("pdp-main-image").first();
    await expect(mainImg).toBeVisible({ timeout: 15_000 });

    const initialSrc = await mainImg.getAttribute("src");
    expect(initialSrc).toBeTruthy();

    await page
      .getByRole("radio", {
        name: new RegExp(`${SECOND_OPTION_NAME}: ${SECOND_OTHER_CHOICE}`, "i"),
      })
      .click();

    await expect
      .poll(async () => mainImg.getAttribute("src"), { timeout: 8_000 })
      .not.toBe(initialSrc);
  });
});
