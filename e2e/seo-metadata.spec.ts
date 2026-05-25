/**
 * cf-nf96: robots.txt + sitemap.xml smoke test — pre-DNS-cutover SEO gate.
 *
 * Context: godfrey's Lighthouse audit (cf-usqt, PR #1112) scored SEO=69 on
 * the Vercel preview. This spec pins the expected robots / sitemap behaviour
 * so a mis-configured deploy (e.g. Vercel preview password wall producing
 * Disallow: /) is caught before cutover.
 *
 * Coverage:
 *   robots.txt  — 200 / text/plain / no Disallow: / / admin paths disallowed
 *   sitemap.xml — 200 / XML content-type / <urlset> root / key page entries
 *   home page   — no JS console errors
 *
 * Run with:
 *   npx playwright test e2e/seo-metadata.spec.ts
 */

import { test, expect } from "@playwright/test";

// ── robots.txt ─────────────────────────────────────────────────────────────

test.describe("robots.txt (cf-nf96)", () => {
  test("returns 200 with text/plain content-type", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.status()).toBe(200);
    const ct = res.headers()["content-type"] ?? "";
    expect(ct).toContain("text/plain");
  });

  test("does NOT contain 'Disallow: /' — crawlers are not blocked", async ({
    request,
  }) => {
    const res = await request.get("/robots.txt");
    const text = await res.text();
    // A bare `Disallow: /` would block every crawler from indexing the site.
    // Matches lines that are exactly `Disallow: /` (with optional whitespace)
    // but NOT `Disallow: /admin` or other sub-paths.
    expect(text).not.toMatch(/^Disallow:\s*\/\s*$/m);
  });

  test("allows all user agents on the public surface (Allow: /)", async ({
    request,
  }) => {
    const res = await request.get("/robots.txt");
    const text = await res.text();
    expect(text).toMatch(/^Allow:\s*\/\s*$/m);
  });

  test("disallows /admin paths (cfw-7ke owner-mode guard)", async ({
    request,
  }) => {
    const res = await request.get("/robots.txt");
    const text = await res.text();
    expect(text).toMatch(/Disallow:\s*\/admin/);
  });

  test("disallows /api/admin paths (cfw-7ke owner-mode guard)", async ({
    request,
  }) => {
    const res = await request.get("/robots.txt");
    const text = await res.text();
    expect(text).toMatch(/Disallow:\s*\/api\/admin/);
  });

  test("includes a Sitemap: reference pointing to /sitemap.xml", async ({
    request,
  }) => {
    const res = await request.get("/robots.txt");
    const text = await res.text();
    expect(text).toMatch(/Sitemap:.*sitemap\.xml/);
  });
});

// ── sitemap.xml ────────────────────────────────────────────────────────────

test.describe("sitemap.xml (cf-nf96)", () => {
  test("returns 200 with XML content-type", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const ct = res.headers()["content-type"] ?? "";
    expect(ct).toMatch(/application\/xml|text\/xml/);
  });

  test("contains <urlset> root element (valid sitemap envelope)", async ({
    request,
  }) => {
    const res = await request.get("/sitemap.xml");
    const text = await res.text();
    expect(text).toContain("<urlset");
  });

  test("contains a <url> entry for the home page (/)", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    const text = await res.text();
    // Match any URL element whose <loc> ends with / or is the bare origin.
    expect(text).toMatch(/<loc>[^<]*\/<\/loc>/);
  });

  test("contains an entry for /shop/futon-frames (category)", async ({
    request,
  }) => {
    const res = await request.get("/sitemap.xml");
    const text = await res.text();
    expect(text).toContain("/shop/futon-frames");
  });

  test("contains an entry for /near (SEO landing hub)", async ({ request }) => {
    const res = await request.get("/sitemap.xml");
    const text = await res.text();
    expect(text).toContain("/near");
  });

  test("contains an entry for /near/asheville (cf-nj16 city page)", async ({
    request,
  }) => {
    const res = await request.get("/sitemap.xml");
    const text = await res.text();
    expect(text).toContain("/near/asheville");
  });

  test("contains an entry for /products/kingston-futon-frame (flagship PDP)", async ({
    request,
  }) => {
    // Products require a live Wix connection; CI builds without WIX_SITE_ID
    // return empty product lists so the entry will be absent.
    test.skip(
      !process.env.WIX_SITE_ID,
      "Wix product sitemap entries require WIX_SITE_ID in environment",
    );
    const res = await request.get("/sitemap.xml");
    const text = await res.text();
    expect(text).toContain("/products/kingston-futon-frame");
  });

  test("does not list noindex pages (spot-check /cart)", async ({ request }) => {
    // Per cf-ataj: noindex pages (/cart, /account, /signup, etc.) must NOT
    // appear in sitemap.xml — Google warns against listing noindex URLs.
    const res = await request.get("/sitemap.xml");
    const text = await res.text();
    // Check a few representative noindex pages.
    expect(text).not.toMatch(/<loc>[^<]*\/cart<\/loc>/);
    expect(text).not.toContain("/account<");
  });

  test("all <loc> entries are absolute URLs (not relative paths)", async ({
    request,
  }) => {
    const res = await request.get("/sitemap.xml");
    const text = await res.text();
    // Extract all <loc> values and verify each starts with http.
    const locs = [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (m) => m[1] ?? "",
    );
    expect(locs.length).toBeGreaterThan(0);
    for (const loc of locs) {
      expect(loc).toMatch(/^https?:\/\//);
    }
  });
});

// ── Home page — console errors ─────────────────────────────────────────────

test.describe("home page — console health (cf-nf96)", () => {
  test.setTimeout(30_000);

  test("loads with no JS console errors", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/", { waitUntil: "domcontentloaded", timeout: 20_000 });
    await page.getByRole("main").waitFor({ state: "visible", timeout: 15_000 });

    expect(consoleErrors).toHaveLength(0);
  });
});
