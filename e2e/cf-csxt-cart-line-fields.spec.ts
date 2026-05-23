/**
 * cf-csxt — /cart page must show thumbnail, line price, subtotal, and
 * estimated total (NOT empty / NOT $0). P0 checkout blocker.
 *
 * Reporter: Stilgar via melania 2026-05-22. Symptom on
 * https://carolina-futons-web.vercel.app/cart with one item (Solstice
 * Futon Frame from prior session):
 *   1. No thumbnail image — ShoppingBag placeholder renders instead
 *   2. No line-item price (unit × qty)
 *   3. Subtotal field empty (or $0)
 *   4. Estimated total has no number
 *   5. "Proceed to checkout" still active — user can submit blind
 *
 * Sister spec: e2e/cart-persistence.spec.ts pins that the LINE RENDERS
 * after PDP → /cart navigation (cfw-7so). This spec pins the FIELDS
 * INSIDE the line + the order-summary block.
 *
 * Run with:
 *   NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1 npx playwright test e2e/cf-csxt-cart-line-fields.spec.ts
 *
 * Helper PR from godfrey (cfutons/crew/godfrey) for quartz's data-
 * hydration fix. Pre-fix: 4 RED. Post-fix: 4 GREEN. cf-ukc6: one cfw
 * push from quartz's branch when he folds his fix on top.
 */

import { test, expect } from "@playwright/test";

const KINGSTON = "/products/kingston-futon-frame";
const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";

// Kingston in fixture mode is $619 at the default Full size — the spec
// asserts on that exact number to prove subtotalCents is populated, not
// just non-empty. If the catalog changes Kingston's default price, update
// this constant + the matching test assertion.
const KINGSTON_DEFAULT_PRICE_LITERAL = "619";

test.describe("/cart line fields populated (cf-csxt)", () => {
  test.skip(!isFixtureMode, "requires NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1");
  test.setTimeout(30_000);

  test.beforeEach(async ({ page }) => {
    await page.goto(KINGSTON);
    const addBtn = page.locator('button:has-text("Add to cart")');
    await expect(addBtn).toBeEnabled({ timeout: 15_000 });
    await addBtn.click();
    await expect(page.locator('[data-testid="cart-drawer"]')).toBeVisible({
      timeout: 5_000,
    });
    await page.goto("/cart");
    await expect(page.locator('[data-testid="cart-line"]')).toBeVisible();
  });

  test("cart-line shows a populated thumbnail <img> (not the placeholder)", async ({
    page,
  }) => {
    const line = page.locator('[data-testid="cart-line"]').first();
    // The /cart page renders `{line.imageUrl ? <img src={line.imageUrl}/> : <ShoppingBag/>}`.
    // Bug: line.imageUrl is undefined post-Wix-hydrate → ShoppingBag placeholder.
    // Assert the <img> exists with a non-empty src. If the bug ships, this
    // test fails because there's no <img> in the thumbnail slot at all.
    const thumb = line.locator("img").first();
    await expect(thumb).toBeVisible();
    const src = await thumb.getAttribute("src");
    expect(src, "thumbnail src must be populated").toBeTruthy();
    expect(
      src!.trim().length,
      "thumbnail src must not be empty string",
    ).toBeGreaterThan(0);
  });

  test("cart-line shows a per-line price reflecting unit price × quantity", async ({
    page,
  }) => {
    // /cart page L96 renders `{formatCents(line.unitPriceCents * line.quantity)}`.
    // Bug: line.unitPriceCents = 0 post-Wix-hydrate → "$0.00". Assert that
    // the visible price matches the Kingston fixture default. If the bug
    // ships, this assertion sees "$0.00" instead of "$619".
    //
    // Helper note for quartz: if /cart line-price gets a dedicated testid
    // (`cart-line-price`, parallel to CartDrawer.tsx:139), swap the regex
    // probe below for the testid lookup in a follow-up commit.
    const line = page.locator('[data-testid="cart-line"]').first();
    await expect(line).toContainText(
      new RegExp(`\\$${KINGSTON_DEFAULT_PRICE_LITERAL}`),
    );
  });

  test("cart-subtotal is non-empty and shows a non-zero dollar amount", async ({
    page,
  }) => {
    // /cart page L168 renders `<dd data-testid="cart-subtotal">{formatCents(subtotalCents)}</dd>`.
    // Bug: subtotalCents = sum of line.unitPriceCents × qty = 0 if hydrate
    // zeroes prices → "$0.00". Assert the literal Kingston price renders.
    const sub = page.locator('[data-testid="cart-subtotal"]');
    await expect(sub).toBeVisible();
    await expect(sub).toContainText(/\$\d/);
    // Literal "619" proves we got the real price, not $0.00 or empty.
    await expect(sub).toContainText(KINGSTON_DEFAULT_PRICE_LITERAL);
  });

  test("cart shows an Estimated total with a non-zero dollar amount", async ({
    page,
  }) => {
    // /cart page L174 renders `{formatCents(subtotalCents)}` in the
    // "Estimated total" <dd>. Bug: subtotalCents=0 → "$0.00".
    //
    // No data-testid on the Estimated-total <dd> today — fall back to
    // querying by the <dt> sibling text. If quartz adds
    // `data-testid="cart-estimated-total"` to /cart page.tsx, swap this
    // for the testid lookup in a follow-up commit.
    const row = page
      .locator("dt", { hasText: /estimated total/i })
      .locator("..");
    await expect(row).toContainText(/\$\d/);
    await expect(row).toContainText(KINGSTON_DEFAULT_PRICE_LITERAL);
  });
});
