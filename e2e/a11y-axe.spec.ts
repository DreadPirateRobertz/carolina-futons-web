// cfw-mny.2: @axe-core/playwright runtime a11y scan on key routes.
//
// WHY this scope
//   The cf-7tkf P2 audit (docs/qa/a11y-audit-2026-05-10.md) flagged three
//   runtime checks that static analysis could not verify. Item 1 was the
//   axe-core / Lighthouse runtime pass; cf-ukc6 (Vercel-credit conservation)
//   gated the Lighthouse half because that half wants a Vercel-preview URL
//   for accurate LCP/CLS interactions. The axe-core half does NOT need
//   Vercel — axe runs in-page against any rendered DOM, so we can scan
//   locally against the same dev-server the existing Playwright suite
//   already boots (playwright.config.ts:48-57).
//
//   cfw-mny.1 (e2e/a11y-smoke.spec.ts) locked the structural primitives
//   (skip-link / lang / main / headers). This spec extends that pattern
//   with axe-core's WCAG 2.1 AA rule pack so a future change that, e.g.,
//   introduces a button-name violation on the home page or a missing
//   alt-text on the Kingston PDP gallery fails CI before merge.
//
// WHAT axe-core covers (and doesn't)
//   axe covers programmatic violations: missing labels, color-contrast on
//   resolved CSS, ARIA misuse, heading order, landmark uniqueness, focusable
//   element accessibility names, etc. It does NOT cover screen-reader
//   announcement order, real keyboard sequencing across pages, or anything
//   that requires user action (focus trap escape, modal close-on-Esc). Those
//   remain owed to cfw-mny (parent) under separate child beads.
//
// ROUTE choice
//   - "/"                              top of funnel; layout shell + hero
//   - "/products/kingston-futon-frame" canonical PDP fixture used by
//                                      pdp-bnpl.spec.ts, rewards.spec.ts,
//                                      cf-lsv4-overlay-path-aware, etc.;
//                                      exercises gallery, variant picker,
//                                      BNPL widget, breadcrumbs — the
//                                      densest a11y surface on the site.
//
// cf-0kbr adds 15 non-ecommerce static pages called out in the WCAG
// 2.1 AA mandate: /about, /faq, /warranty, /shipping, /returns,
// /sustainability, /getting-it-home, /financing, /videos, /blog, /guides,
// /near, /reviews, /visit. /contact has its own dedicated test below
// (lines ~144+) because it carries a form with interactive validation.
// These are primarily text/info pages so they have lower a11y surface
// area than the PDP, but they still carry disclosure patterns (/faq
// accordion) and embedded media (/videos). cf-cm5xq added /visit.
//
// IF axe surfaces a violation
//   File each as its own bead (cfw-mny.2 only ships the harness; remediation
//   lands separately so this PR stays scoped). The test failure message
//   already includes the violation id, impact, and selectors — paste that
//   into the new bead.

import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGE_TIMEOUT = 15_000;
const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";

// WCAG 2.1 AA is the project's a11y target per cf-7tkf audit. The four tags
// cover the legal/policy baseline (2.0 A+AA) plus the 2.1 additions
// (orientation, status messages, etc.). axe maps each rule to one or more
// of these tags; restricting to these four keeps the scan to the rules the
// audit committed to, not best-practice rules that add noise.
const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

test.describe("a11y axe-core runtime scan (cfw-mny.2)", () => {
  test("home page (/) has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/");
    // Wait for the hero/CTA region to settle. networkidle is the right gate
    // for Next.js client-hydration finishing because hydration completes
    // synchronously after the last hydration RSC payload finishes streaming;
    // axe needs the post-hydration DOM (event handlers attached, ARIA
    // updated) for accurate violation detection.
    await page.waitForLoadState("networkidle");

    // One known color-contrast violation on the home page is tracked under
    // a dedicated remediation bead; exclude exactly that region so the rest
    // of the home page is still regression-guarded by this spec.
    // When a bead lands a fix, remove the corresponding .exclude() line —
    // axe will then guard that region too. **Do not add new excludes here
    // without a paired bead** — that would silently drop coverage.
    //   cfw-7q40 (P1) — hero 'Shop Collection' CTA contrast 2.66 (primary action)
    //
    // Removed exclusions (fixes already merged):
    //   cfw-80gx → PR #1031: Instagram link contrast fixed (#E1306C → #C01757)
    //   cfw-y1j9 → PR #1019: GiftCardPromo eyebrow contrast fixed (text-white/50 → /70)
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .exclude("[data-slot='site-header-hero']") // cfw-7q40
      .analyze();

    // If this fails, the assertion message prints every violation with id,
    // impact, help URL, and the selector(s) — paste that into a new bead
    // and remediate there, not by relaxing this test.
    expect(results.violations).toEqual([]);
  });

  test("Kingston PDP (/products/kingston-futon-frame) has no WCAG 2.1 AA violations", async ({
    page,
  }) => {
    await page.goto("/products/kingston-futon-frame");
    await page.waitForLoadState("networkidle");

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
  });

  // ── cf-0kbr: non-ecommerce static pages ──────────────────────────────────
  //
  // Each test is independent so CI reports the failing page by name.
  // Known pre-existing violations discovered during the cf-0kbr audit pass
  // are excluded with a paired bead reference (same policy as / above).

  for (const route of [
    "/about",
    "/faq",
    "/warranty",
    "/shipping",
    "/returns",
    "/sustainability",
    "/getting-it-home",
    "/financing",
    "/videos",
    "/blog",
    "/guides",
    "/near",
    "/near/hendersonville", // cf-2gbnk: city landing pages
    "/near/asheville",
    "/near/charlotte",
    "/near/raleigh",
    "/near/greensboro",
    "/near/greenville",
    "/near/spartanburg",
    "/near/columbia",
    "/reviews",
    "/search", // cf-m2pas
    "/visit",
  ]) {
    test(`${route} has no WCAG 2.1 AA violations`, async ({ page }) => {
      // Guard: if the route returns non-200, axe would scan the 404 page and
      // silently pass. Assert status first so any missing route fails loudly.
      const response = await page.goto(route);
      expect(response, `${route} did not return a valid HTTP response`).not.toBeNull();
      expect(response!.status()).toBe(200);
      await page.waitForLoadState("networkidle");

      const results = await new AxeBuilder({ page })
        .withTags(WCAG_AA_TAGS)
        .analyze();

      expect(results.violations).toEqual([]);
    });
  }

  test("/contact has no WCAG 2.1 AA violations (cf-0kbr — includes form + JSON-LD from PR #1074)", async ({
    page,
  }) => {
    const response = await page.goto("/contact");
    expect(response, "/contact did not return a valid HTTP response").not.toBeNull();
    expect(response!.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    // Wait for the contact form specifically (not the first form in DOM order,
    // which could be AppointmentForm) — matches the selector pattern from
    // contact-page.spec.ts; Suspense-deferred forms need this gate.
    await page.getByRole("form", { name: /contact form/i }).waitFor({ state: "visible", timeout: PAGE_TIMEOUT });

    // Exclude the Turnstile CAPTCHA iframe — third-party widget with its
    // own a11y surface that CF does not control. cf-evt4 ensures it degrades
    // gracefully on preview domains; the widget itself is out-of-scope.
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .exclude("[id^='cf-chl-widget']")
      .exclude(".cf-turnstile")
      .analyze();

    expect(results.violations).toEqual([]);
  });

  // ── cf-97im5: populated /search results — fixture mode ───────────────────
  //
  // The parametric loop above hits /search (no ?q) and only covers the
  // empty-state DOM. The results branch renders a SearchTabs <nav>,
  // role="status" aria-live count, and product cards — none of which
  // exist in the empty-state. This test gates that branch.
  //
  // Fixture mode required: searchProducts() degrades to the FIXTURE_PRODUCTS
  // array only when NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1; without it the Wix
  // SDK call returns an empty set and the DOM reverts to no-results.
  test(
    "/search?q=kingston (populated results) has no WCAG 2.1 AA violations (cf-97im5)",
    async ({ page }) => {
      test.skip(!isFixtureMode, "requires NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1");
      const response = await page.goto("/search?q=kingston", {
        timeout: PAGE_TIMEOUT,
      });
      expect(response, "/search?q=kingston did not return a valid HTTP response").not.toBeNull();
      expect(response!.status()).toBe(200);
      await page.waitForLoadState("networkidle");
      // Gate on the products section specifically — search-total-count renders
      // for both populated and no-results states. [data-slot="search-products"]
      // is populated-branch-only and proves SearchTabs + product cards rendered.
      await page.locator('[data-slot="search-products"]').waitFor({
        state: "visible",
        timeout: PAGE_TIMEOUT,
      });

      const results = await new AxeBuilder({ page })
        .withTags(WCAG_AA_TAGS)
        .analyze();

      expect(results.violations).toEqual([]);
    },
  );
});
