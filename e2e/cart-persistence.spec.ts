/**
 * Cart persistence E2E (cfw-7so) — fixture mode.
 *
 * Run with:
 *   NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1 npx playwright test e2e/cart-persistence.spec.ts
 *
 * The bug: clicking Add to cart on a PDP opened the drawer with the line
 * (in-memory state), but navigating to /cart rendered "Your cart is empty"
 * because the hard-nav remount of CartProvider lost the state and the
 * server-side hydrate either had no Wix session cookie (fixture mode) or
 * raced the cart write (real Wix on first visit).
 *
 * The fix: CartProvider persists its state to localStorage and rehydrates on
 * mount, so a hard nav from PDP to /cart paints the cart synchronously while
 * the server hydrate settles in the background.
 */

import { test, expect, type Page } from "@playwright/test";

const KINGSTON = "/products/kingston-futon-frame";
const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";

// cfw-38ij: same hydration race as the pdp-gallery-zoom helper. The ATC
// button is rendered SSR-side so the locator resolves immediately, but
// its React onClick handler isn't attached until the AddToCartButton
// client island hydrates. Bare `.click()` on a cold page load is a
// no-op; the drawer never opens; downstream assertions fail. Retry the
// click → drawer-visible pair until both succeed together.
async function addKingstonToCart(page: Page) {
  await page.goto(KINGSTON);
  // PDP renders TWO Add-to-cart buttons: the main one inside <main> and
  // the sticky-bottom CTA (PdpStickyCta) that appears when the user
  // scrolls past the hero. `.first()` pins to the main one — it's the
  // primary purchase affordance and is always rendered at top of
  // PdpInteractive regardless of scroll position.
  const addBtn = page.locator('button:has-text("Add to cart")').first();
  await expect(addBtn).toBeEnabled({ timeout: 15_000 });
  await expect(async () => {
    await addBtn.click();
    await expect(page.locator('[data-testid="cart-drawer"]')).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 15_000, intervals: [500, 1_000, 2_000] });
}

test.describe("cart persistence — PDP → /cart (cfw-7so)", () => {
  test.skip(!isFixtureMode, "requires NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1");
  test.setTimeout(30_000);

  test("PDP add to cart → /cart shows the item", async ({ page }) => {
    await addKingstonToCart(page);

    const drawer = page.locator('[data-testid="cart-drawer"]');
    await expect(drawer.locator('[data-testid="cart-line"]')).toBeVisible();

    // Hard nav to /cart — this is the failure case in the original bug.
    await page.goto("/cart");

    // Cart page must show the line, not the empty-state copy.
    const cartLine = page.locator('[data-testid="cart-line"]');
    await expect(cartLine).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText(/your cart is empty/i)).toHaveCount(0);

    // Subtotal reflects Kingston's default-variant price (Full = $619 in
    // src/lib/fixtures/products.ts) — proves the hydrated line is the same
    // one we added, not a stub. cfw-dnf made Kingston a mirror of production
    // catalog shape: 2 finishes × 3 sizes with size-distinct prices, so
    // default = first variant = Full size = $619 (was $399 pre-cfw-dnf).
    const subtotal = page.locator('[data-testid="cart-subtotal"]');
    await expect(subtotal).toContainText("619");
  });

  test("cart persists across a page reload", async ({ page }) => {
    await addKingstonToCart(page);

    await page.goto("/cart");
    await expect(page.locator('[data-testid="cart-line"]')).toBeVisible();

    await page.reload();
    await expect(page.locator('[data-testid="cart-line"]')).toBeVisible();
  });

  test("cart persists across new tabs in the same browser context", async ({
    context,
    page,
  }) => {
    await addKingstonToCart(page);

    // localStorage is scoped to the browser context, shared across tabs.
    const newTab = await context.newPage();
    await newTab.goto("/cart");
    await expect(newTab.locator('[data-testid="cart-line"]')).toBeVisible();
  });
});
