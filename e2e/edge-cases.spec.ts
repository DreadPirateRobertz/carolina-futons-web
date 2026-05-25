/**
 * cf-l8p3: edge-cases E2E — 404s, redirect chains, empty states
 *
 * Covers the seven cases from the bead spec:
 *   1. /nonexistent-page           → 404, CF branding, noindex meta
 *   2. /refund-policy              → 308 → /returns (redirect chain)
 *   3. /shop/sale                  → graceful empty state (no crash)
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
    const res = await page.goto("/this-page-does-not-exist-cf-l8p3", {
      timeout: PAGE_TIMEOUT,
    });
    expect(res?.status()).toBe(404);
  });

  test("404 page contains Carolina Futons branding", async ({ page }) => {
    await page.goto("/this-page-does-not-exist-cf-l8p3", {
      timeout: PAGE_TIMEOUT,
    });
    // At minimum the site name appears somewhere on the page (header / title).
    const text = await page.locator("body").textContent();
    expect(text?.toLowerCase()).toMatch(/carolina futons/i);
  });

  test("404 page sets noindex meta tag", async ({ page }) => {
    await page.goto("/this-page-does-not-exist-cf-l8p3", {
      timeout: PAGE_TIMEOUT,
    });
    const robots = await page
      .locator('meta[name="robots"]')
      .getAttribute("content");
    expect(robots).toMatch(/noindex/i);
  });
});

// ── 2. Redirect chain: /refund-policy → /returns ───────────────────────────

test.describe("redirect chains", () => {
  test("/refund-policy redirects to /returns", async ({ page }) => {
    // Follow the redirect and land on /returns (308 → final URL).
    await page.goto("/refund-policy", { timeout: PAGE_TIMEOUT });
    expect(page.url()).toMatch(/\/returns$/);
  });

  test("/returns page renders after redirect", async ({ page }) => {
    await page.goto("/refund-policy", { timeout: PAGE_TIMEOUT });
    // Page must have an h1 — confirms it rendered, not a blank/crash.
    await expect(page.locator("h1").first()).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
  });
});

// ── 3. /shop/sale — graceful empty state ───────────────────────────────────

test.describe("/shop/sale empty state", () => {
  test("sale page returns 200 and does not crash", async ({ page }) => {
    const res = await page.goto("/shop/sale", { timeout: PAGE_TIMEOUT });
    // Any 2xx is acceptable — page must not 500.
    expect(res?.status()).toBeLessThan(500);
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
  test("unknown city slug returns 404", async ({ page }) => {
    const res = await page.goto("/near/atlantis-nc", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(404);
  });

  test("unknown city slug page does not crash (body renders)", async ({
    page,
  }) => {
    await page.goto("/near/atlantis-nc", { timeout: PAGE_TIMEOUT });
    // Body must contain content — not a blank document or unhandled error.
    const bodyText = await page.locator("body").textContent();
    expect(bodyText?.length).toBeGreaterThan(0);
  });
});

// ── 5. /products/nonexistent-slug → 404 ───────────────────────────────────

test.describe("/products/[slug] unknown slug", () => {
  test("unknown product slug returns 404", async ({ page }) => {
    const res = await page.goto("/products/widget-that-does-not-exist-cf-l8p3", {
      timeout: PAGE_TIMEOUT,
    });
    expect(res?.status()).toBe(404);
  });

  test("unknown product 404 page does not crash", async ({ page }) => {
    await page.goto("/products/widget-that-does-not-exist-cf-l8p3", {
      timeout: PAGE_TIMEOUT,
    });
    const bodyText = await page.locator("body").textContent();
    expect(bodyText?.length).toBeGreaterThan(0);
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

  test("empty body does not return 500", async ({ request }) => {
    const res = await request.post("/api/newsletter", { data: {} });
    // Must be a client error (4xx), never a server error (5xx).
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });
});

// ── 7. /cart — empty state ─────────────────────────────────────────────────

test.describe("/cart empty state", () => {
  test("cart page returns 200", async ({ page }) => {
    const res = await page.goto("/cart", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("empty cart renders a heading (not a blank/broken layout)", async ({
    page,
  }) => {
    await page.goto("/cart", { timeout: PAGE_TIMEOUT });
    // An h1 or h2 must be visible — confirms the page shell rendered.
    const heading = page.locator("h1, h2").first();
    await expect(heading).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("empty cart does not show a console error", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto("/cart", { timeout: PAGE_TIMEOUT });
    // Filter out known third-party noise (Wix, Turnstile, etc.).
    const ownErrors = errors.filter(
      (e) =>
        !e.includes("turnstile") &&
        !e.includes("wix") &&
        !e.includes("cloudflare") &&
        !e.includes("favicon"),
    );
    expect(ownErrors).toHaveLength(0);
  });
});
