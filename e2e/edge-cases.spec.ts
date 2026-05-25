/**
 * Edge-case QA spec — cf-l8p3
 *
 * Covers: 404 pages, redirect chains, empty states, and API error paths.
 * Each test is labelled with the bead case number from the AC.
 *
 * Run with:
 *   npx playwright test e2e/edge-cases.spec.ts
 */

import { test, expect } from "@playwright/test";

test.describe("edge cases — 404, redirects, empty states, API errors (cf-l8p3)", () => {
  test.setTimeout(30_000);

  // ── Case 1: unknown route → 404 with CF branding + noindex ──────────

  test("C1: /nonexistent-page → 404 with CF branding and noindex meta", async ({
    page,
  }) => {
    const res = await page.goto("/nonexistent-page-xyz-cf-l8p3");
    // Next.js 404 responds with 404 status.
    expect(res?.status()).toBe(404);

    // CF-branded heading present — not a raw Next.js or Vercel error page.
    const heading = page.getByRole("heading", { name: /page not found/i });
    await expect(heading).toBeVisible();

    // noindex must be set so crawlers don't index missing pages.
    const robots = await page
      .locator('meta[name="robots"]')
      .getAttribute("content");
    expect(robots).toMatch(/noindex/i);
  });

  // ── Case 2: /refund-policy 308 redirect → /returns ─────────────────

  test("C2: /refund-policy → 308 permanent redirect → /returns", async ({
    page,
    request,
  }) => {
    // Verify the 308 status directly — page.goto follows redirects so we
    // must intercept before the chain to confirm permanent (not temporary).
    const redirectRes = await request.get("/refund-policy", {
      maxRedirects: 0,
    });
    expect(redirectRes.status()).toBe(308);
    expect(redirectRes.headers()["location"]).toMatch(/\/returns$/);

    // Also confirm the full navigation lands at /returns with a 200.
    const res = await page.goto("/refund-policy");
    expect(page.url()).toMatch(/\/returns$/);
    expect(res?.status()).toBe(200);
  });

  // ── Case 3: /shop/sale with no sale items → graceful empty state ────

  test("C3: /shop/sale renders graceful empty state (no crash)", async ({
    page,
  }) => {
    const res = await page.goto("/shop/sale");
    // Page must load (not 500).
    expect(res?.status()).toBe(200);

    // Either products rendered OR the empty-state copy appears — never a
    // crash / blank body. Next.js fixture mode may populate products; in that
    // case the empty-state copy is absent and the grid is present instead.
    const hasProducts = await page
      .locator('[data-slot="product-card"]')
      .count()
      .then((n) => n > 0);
    const hasEmptyState = await page
      .getByText(/No products found in this collection|nothing on sale|No items are on sale right now/i)
      .isVisible()
      .catch(() => false);

    expect(hasProducts || hasEmptyState).toBe(true);
  });

  // ── Case 4: /near/[nonexistent-city] → 404 (not crash) ─────────────

  test("C4: /near/nonexistent-city-xyz → 404 (not 500)", async ({ page }) => {
    const res = await page.goto("/near/nonexistent-city-xyz-cf-l8p3");
    expect(res?.status()).toBe(404);

    // Must render CF 404 page, not a raw error boundary.
    await expect(page.getByRole("heading", { name: /page not found/i })).toBeVisible();
  });

  // ── Case 5: /products/[nonexistent-slug] → 404 (not crash) ─────────

  test("C5: /products/nonexistent-slug-xyz → 404 (not 500)", async ({
    page,
  }) => {
    const res = await page.goto("/products/nonexistent-slug-xyz-cf-l8p3");
    expect(res?.status()).toBe(404);

    await expect(page.getByRole("heading", { name: /page not found/i })).toBeVisible();
  });

  // ── Case 6: /api/newsletter with malformed body → 400 (not 500) ────

  test("C6: POST /api/newsletter with malformed body → 400", async ({
    request,
  }) => {
    // Missing email field entirely.
    const res = await request.post("/api/newsletter", {
      data: { not_an_email: "garbage" },
    });
    expect(res.status()).toBe(400);
  });

  test("C6b: POST /api/newsletter with invalid email format → 400", async ({
    request,
  }) => {
    const res = await request.post("/api/newsletter", {
      data: { email: "not-an-email" },
    });
    expect(res.status()).toBe(400);
  });

  // ── Case 7: /cart with no items → empty state (not broken layout) ──

  test("C7: /cart with empty cart renders empty state (not broken layout)", async ({
    page,
  }) => {
    // Register before navigation so load-time crashes are captured.
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    // Navigate to /cart without adding anything — cold session, no cookies.
    const res = await page.goto("/cart");
    expect(res?.status()).toBe(200);

    // "Your cart is empty." copy must be visible.
    await expect(
      page.getByText(/your cart is empty/i),
    ).toBeVisible();

    // Allow hydration to settle, then assert no unfiltered JS errors.
    // Hydration warnings are suppressed — they are expected in dev mode.
    await page.waitForTimeout(500);
    expect(errors.filter((e) => !/hydration/i.test(e))).toHaveLength(0);
  });
});
