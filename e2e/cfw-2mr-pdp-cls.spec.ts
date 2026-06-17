// cfw-2mr: runtime CLS measurement on PDP — pairs with the static analysis
// in the bead's DESIGN field. Validates that BnplWidget + PriceLockGuarantee
// (both dynamic-imported per cf-u67q to cut TBT) don't regress CLS past the
// Web Vitals "needs improvement" threshold (0.1) when they hydrate.
//
// WHY in-browser PerformanceObserver instead of Lighthouse
//   Lighthouse adds CPU/network throttling that helps for LCP/TBT but skews
//   CLS only marginally — the layout-shift entries themselves are the same
//   API surface. Running via Playwright reuses the existing dev-server
//   webServer + Kingston fixture so the spec runs without a Vercel preview
//   URL (cf-ukc6 lifted 2026-05-15, but pacing remains: keeping this off
//   the deploy pipeline).
//
// FIXTURE MODE
//   Kingston ($619) + Monterey ($479) are both in src/lib/fixtures/products.ts
//   and exercise the BnplWidget gate (≥ $50). Skipped outside fixture mode
//   because real Wix renders would make the measurement non-deterministic.
//
// WHAT this catches
//   - SSR HTML width/height drift between server + first hydrated render
//   - Late-loading chunks reflowing above-the-fold content (the cf-u67q risk)
//   - Image LCP candidates without intrinsic dimensions (separate from BNPL
//     but cheap to catch here since CLS is the metric)
//
// WHAT this does NOT catch
//   - Lighthouse-specific scoring (uses different weights past 5s)
//   - Real network conditions / variant-image swap on click (no user input
//     simulated; CLS by definition excludes shifts after a tap/keypress)

import { test, expect } from "@playwright/test";

const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";

// Web Vitals threshold for CLS: < 0.1 is "good", 0.1–0.25 is "needs
// improvement". The bead asks us to file a follow-up if CLS ≥ 0.1.
const CLS_THRESHOLD = 0.1;

// Routes the bead specifically calls out (Kingston + one additional PDP;
// Solstice isn't a fixture product, so Monterey stands in as the second
// dense PDP — both have BnplWidget + PriceLockGuarantee mounted).
const PDP_ROUTES = [
  { name: "Kingston futon frame ($619)", path: "/products/kingston-futon-frame" },
  { name: "Monterey platform bed ($479)", path: "/products/monterey-platform-bed" },
] as const;

interface ClsCollectorWindow extends Window {
  __cfw2mrShifts?: number[];
}

test.describe("PDP cumulative layout shift (cfw-2mr)", () => {
  test.skip(!isFixtureMode, "requires NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1");
  test.setTimeout(45_000);

  for (const route of PDP_ROUTES) {
    test(`${route.name} stays under CLS ${CLS_THRESHOLD}`, async ({ page }) => {
      // Hook PerformanceObserver before navigation so we don't miss any
      // layout-shift entries emitted during initial paint/hydration.
      await page.addInitScript(() => {
        const w = window as ClsCollectorWindow;
        w.__cfw2mrShifts = [];
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            // LayoutShift is a PerformanceEntry subtype; the cast keeps the
            // spec self-contained without pulling in @types extensions.
            const shift = entry as PerformanceEntry & {
              value: number;
              hadRecentInput: boolean;
            };
            if (!shift.hadRecentInput) w.__cfw2mrShifts!.push(shift.value);
          }
        });
        observer.observe({ type: "layout-shift", buffered: true });
      });

      await page.goto(route.path, { waitUntil: "networkidle" });

      // Settle for several beats to let dynamic chunks (BnplWidget,
      // PriceLockGuarantee) finish their hydration mount cycle. 2.5s
      // is generous for dev-server hydration without making the spec slow.
      await page.waitForTimeout(2_500);

      const cls = await page.evaluate(() => {
        const w = window as ClsCollectorWindow;
        return (w.__cfw2mrShifts ?? []).reduce((a, b) => a + b, 0);
      });

      // Log the measured value into the test output so the bead can quote
      // real numbers when closing — not just "passed".
      console.log(`[cfw-2mr] ${route.path} CLS=${cls.toFixed(4)}`);

      expect(cls, `CLS for ${route.path} exceeds Web Vitals threshold`).toBeLessThan(
        CLS_THRESHOLD,
      );
    });
  }
});
