import { test, expect } from "@playwright/test";

// cfw-w8ee (morgott): site-wide horizontal layout-shell containment at
// mobile widths. Pre-fix, the Header's icon-cluster (284px) + logo +
// wordmark (~148px) = 432px static content extent forced `body.clientWidth`
// to 432 on every viewport — meaning every `w-full` / `100%` child
// rendered against 432, not the visible viewport, cascading the overflow
// throughout the page tree. (`overflow-x: clip` on body prevented a
// visible horizontal scrollbar but did NOT cap body's actual box width.)
//
// Layout-shell fix in globals.css adds `max-width: 100vw` to body + html
// so the body's box is anchored to the visible viewport regardless of
// child intrinsic widths. Downstream `w-full` children now compute
// against the visible viewport. The actual cluster reachability bug
// (cart-trigger at x=432, off-screen on iPhone SE 1st gen) is owned by
// cfw-pqt7's Header.tsx-level icon shrink — cfw-w8ee is purely the
// containment so other descendants can't repeat the cascade.
//
// What this spec asserts (the metrics the fix actually moves):
//   - body.clientWidth ≤ viewport  (was 432, now 100vw — children inherit right)
//   - html.scrollWidth ≤ viewport  (already true pre-fix via overflow-x:clip)
// NOT asserted: body.scrollWidth ≤ viewport. CSS `overflow-x: clip` is
// non-scrolling containment — it clips paint but doesn't reduce
// scrollWidth, which measures the natural content extent regardless of
// box constraints. Reducing body.scrollWidth requires SHRINKING the
// offending child (the Header cluster), which is cfw-pqt7's scope.
//
// Lenis note: html.lenis intercepts window.scrollTo, but for these
// invariants we only need DOM ready + an unscrolled measurement.

// cfw-w8ee (follow-up, this CL): /design-a-room was missing from the route
// list even though its RoomPlannerCanvas renders a fixed 600×480 px child.
// The existing `<div className="overflow-x-auto">` wrapper appears to
// contain horizontal scroll on desktop, but on the narrowest mobile widths
// (320×568, 375×667) body.scrollWidth was leaking past the viewport because
// the wrapper has no explicit `max-w-full` and `overflow-x: clip` on <html>
// only clips paint, not the underlying scrollWidth metric the cluster
// reachability cascade depends on. Add the route here so this CL's
// containment fix in RoomPlannerCanvas is regression-protected at every
// mobile width morgott's site-wide rollup already exercises.
const ROUTES = [
  "/",
  "/account",
  "/shop/futon-frames",
  "/cart",
  "/design-a-room",
] as const;
const WIDTHS = [
  { name: "320×568-se1", width: 320, height: 568 },
  { name: "375×667-se2", width: 375, height: 667 },
  { name: "390×844-iphone13", width: 390, height: 844 },
  { name: "414×896-iphone11", width: 414, height: 896 },
] as const;

for (const vp of WIDTHS) {
  test.describe(`cfw-w8ee site-wide overflow @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const route of ROUTES) {
      test(`body.scrollWidth ≤ viewport on ${route}`, async ({ page }) => {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        // Settle Lenis + LCP image + announcement-bar copy fetch.
        await page.waitForTimeout(500);
        const measurements = await page.evaluate(() => ({
          bodyClientWidth: document.body.clientWidth,
          htmlScrollWidth: document.documentElement.scrollWidth,
          htmlClientWidth: document.documentElement.clientWidth,
          innerWidth: window.innerWidth,
        }));
        // 1px slack for sub-pixel rounding on devicePixelRatio boundaries.
        const cap = vp.width + 1;
        // body.clientWidth is the value `w-full` / `100%` children inherit.
        // Pre-fix this was 432 site-wide; post-fix it equals viewport.
        expect(
          measurements.bodyClientWidth,
          `body.clientWidth=${measurements.bodyClientWidth} > viewport ${vp.width} on ${route} @ ${vp.name} — layout-shell containment regression (children inherit a too-wide parent)`,
        ).toBeLessThanOrEqual(cap);
        // html.scrollWidth is the standard "wider than screen" check used
        // by Lighthouse, axe-core, etc. Already true pre-fix via
        // overflow-x:clip on html, but we re-assert here so a regression
        // that drops the clip rule also trips.
        expect(
          measurements.htmlScrollWidth,
          `html.scrollWidth=${measurements.htmlScrollWidth} > viewport ${vp.width} on ${route} @ ${vp.name}`,
        ).toBeLessThanOrEqual(cap);
        expect(measurements.htmlClientWidth).toBeLessThanOrEqual(cap);
      });
    }
  });
}
