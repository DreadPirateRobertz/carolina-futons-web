/**
 * cf-l8p3: edge-cases E2E — 404s, redirect chains, empty states
 *
 * Covers the seven cases from the bead spec:
 *   1. /nonexistent-page           → 404, CF branding, noindex meta
 *   2. /refund-policy              → 308 → /returns (redirect chain)
 *   3. /shop/sale                  → 200 + renders h1 (no crash)
 *   4. /near/nonexistent-city      → 404 (not crash)
 *   5. /products/nonexistent-slug  → 404 (not crash)
 *   6. /api/newsletter malformed   → 400 (not 500)
 *   7. /cart with empty cart       → empty state UI (not broken layout)
 *
 * No Wix auth required — all cases are visitor-accessible or use the
 * request fixture directly.
 */

import { test, expect } from "@playwright/test";

const PAGE_TIMEOUT = 15_000;

// ── 1. Generic 404 ─────────────────────────────────────────────────────────

test.describe("404 page", () => {
  test("unknown route returns 404 status", async ({ page }) => {
    const res = await page.goto("/this-page-does-not-exist-cf-l8p3");
    expect(res!.status()).toBe(404);
  });

  test("404 page contains Carolina Futons branding", async ({ page }) => {
    await page.goto("/this-page-does-not-exist-cf-l8p3");
    const text = await page.locator("body").textContent();
    expect(text).toMatch(/carolina futons/i);
  });

  test("404 page sets noindex meta tag", async ({ page }) => {
    await page.goto("/this-page-does-not-exist-cf-l8p3");
    const robots = await page
      .locator('meta[name="robots"]')
      .getAttribute("content");
    expect(robots).toMatch(/noindex/i);
  });
});

// ── 2. Redirect chain: /refund-policy → /returns ───────────────────────────

test.describe("redirect chains", () => {
  test("/refund-policy follows redirect and lands on /returns", async ({
    page,
  }) => {
    // Playwright follows redirects by default; the final URL must be /returns.
    await page.goto("/refund-policy", { timeout: PAGE_TIMEOUT });
    expect(page.url()).toMatch(/\/returns$/);
  });

  test("/returns page renders an h1 after redirect", async ({ page }) => {
    await page.goto("/refund-policy", { timeout: PAGE_TIMEOUT });
    await expect(page.locator("h1").first()).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
  });
});

// ── 3. /shop/sale — renders without crash ──────────────────────────────────

test.describe("/shop/sale", () => {
  test("sale page returns 200", async ({ page }) => {
    const res = await page.goto("/shop/sale", { timeout: PAGE_TIMEOUT });
    expect(res!.status()).toBe(200);
  });

  test("sale page renders an h1 heading", async ({ page }) => {
    await page.goto("/shop/sale", { timeout: PAGE_TIMEOUT });
    await expect(page.locator("h1").first()).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
  });
});

// ── 4. /near/nonexistent-city → 404 ───────────────────────────────────────

test.describe("/near/[city-slug] unknown slug", () => {
  // Slug deliberately nonsensical to avoid future city additions colliding.
  const UNKNOWN_CITY = "/near/atlantis-does-not-exist-cf-l8p3";

  test("unknown city slug returns 404", async ({ page }) => {
    const res = await page.goto(UNKNOWN_CITY, { timeout: PAGE_TIMEOUT });
    expect(res!.status()).toBe(404);
  });

  test("unknown city 404 page renders CF branding (not a crash)", async ({
    page,
  }) => {
    await page.goto(UNKNOWN_CITY, { timeout: PAGE_TIMEOUT });
    const text = await page.locator("body").textContent();
    expect(text).toMatch(/carolina futons/i);
  });
});

// ── 5. /products/nonexistent-slug → 404 ───────────────────────────────────

test.describe("/products/[slug] unknown slug", () => {
  const UNKNOWN_SLUG = "/products/widget-that-does-not-exist-cf-l8p3";

  test("unknown product slug returns 404", async ({ page }) => {
    const res = await page.goto(UNKNOWN_SLUG, { timeout: PAGE_TIMEOUT });
    expect(res!.status()).toBe(404);
  });

  test("unknown product 404 page renders CF branding (not a crash)", async ({
    page,
  }) => {
    await page.goto(UNKNOWN_SLUG, { timeout: PAGE_TIMEOUT });
    const text = await page.locator("body").textContent();
    expect(text).toMatch(/carolina futons/i);
  });
});

// ── 6. /api/newsletter malformed body → 400 ───────────────────────────────

test.describe("/api/newsletter malformed input", () => {
  test("missing email field returns 400", async ({ request }) => {
    const res = await request.post("/api/newsletter", {
      data: { not_an_email: "hello" },
    });
    expect(res.status()).toBe(400);
  });

  test("non-string email returns 400", async ({ request }) => {
    const res = await request.post("/api/newsletter", {
      data: { email: 12345 },
    });
    expect(res.status()).toBe(400);
  });

  test("empty body returns 400", async ({ request }) => {
    const res = await request.post("/api/newsletter", { data: {} });
    expect(res.status()).toBe(400);
  });
});

// ── 7. /cart — empty state ─────────────────────────────────────────────────

test.describe("/cart empty state", () => {
  test("cart page returns 200", async ({ page }) => {
    const res = await page.goto("/cart", { timeout: PAGE_TIMEOUT });
    expect(res!.status()).toBe(200);
  });

  test("empty cart renders a heading (not a blank/broken layout)", async ({
    page,
  }) => {
    await page.goto("/cart", { timeout: PAGE_TIMEOUT });
    await expect(page.locator("h1, h2").first()).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
  });

  test("empty cart has no own-code console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto("/cart", { timeout: PAGE_TIMEOUT });
    // Filter third-party noise by URL prefix, not loose substring, so
    // own-code errors mentioning third-party names are not swallowed.
    const ownErrors = errors.filter(
      (e) =>
        !e.match(/challenges\.cloudflare\.com/) &&
        !e.match(/static\.parastorage\.com/) &&
        !e.match(/static\.wixstatic\.com/) &&
        !e.match(/\/favicon\./) &&
        !e.match(/turnstile/i),
    );
    expect(ownErrors).toHaveLength(0);
  });
});
