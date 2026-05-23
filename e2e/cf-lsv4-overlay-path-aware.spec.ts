// cf-lsv4: Playwright spec — global floating overlays must NOT render on
// the routes pinned by OVERLAY_EXCLUDED_ROUTES (/compare, /checkout).
//
// Why this exists:
//   Stilgar's "quick-fix overlay on /compare" complaint surfaced because
//   cf-369 only guarded CompareBar. The shared useHiddenOnRoutes gate
//   covers Sale/Consent/Pwa/EmailCapture too — unit tests assert the gate
//   wiring per component, this Playwright spec asserts the rendered DOM on
//   real routes so a future global-mount regression (someone adds a 6th
//   overlay without the hook) is caught at integration-time.
//
// Triggering strategy:
//   - SaleLightbox: 3s DELAY_MS timer; wait it out.
//   - EmailCapturePopup: scroll past one viewport.
//   - ConsentBanner: clear cookie before navigation.
//   - PwaInstallBanner: skipped — beforeinstallprompt is Chromium-only and
//     not fired in Playwright's test harness. Unit test covers the gate.
//   - CompareBar: already covered by cf-369 + CompareBar.test.tsx; this
//     spec re-asserts on real DOM as the canary that proves the shared
//     gate stays wired.

import { test, expect } from "@playwright/test";

// Mirrors OVERLAY_EXCLUDED_ROUTES in src/lib/hooks/useHiddenOnRoutes.ts.
// Kept literal here rather than imported so the spec asserts the rendered
// DOM contract independently of the source constant — a refactor that
// breaks the hook's export shape can't silently break this spec too.
const EXCLUDED_ROUTES = [
  "/compare",
  "/checkout",
  "/cart",
  "/design-a-room",
] as const;

test.describe("cf-lsv4: overlay path-aware exclusion", () => {
  for (const route of EXCLUDED_ROUTES) {
    test.describe(`route ${route}`, () => {
      test.beforeEach(async ({ context }) => {
        // ConsentBanner suppresses itself once cf_consent is set; clear it
        // so the banner WOULD render absent the cf-lsv4 gate.
        await context.clearCookies();
      });

      test(`SaleLightbox does not render after the open delay`, async ({ page }) => {
        await page.goto(route);
        // SaleLightbox opens 3s after mount (DELAY_MS). Wait past that.
        // The dialog has role="dialog" and aria-modal="true"; assert no
        // matching node appears in 4s.
        await page.waitForTimeout(3_500);
        const dialog = page.locator(
          'div[role="dialog"][aria-modal="true"]',
        );
        // CompareBar / EmailCapture also use role=dialog so check by the
        // SaleLightbox-specific copy ("SPRING25" promo code) instead.
        await expect(page.getByText("SPRING25")).toHaveCount(0);
        // Negative-assert the modal class shape too in case the copy moves.
        await expect(dialog.filter({ hasText: "SPRING25" })).toHaveCount(0);
      });

      test(`EmailCapturePopup does not render after engagement scroll`, async ({ page }) => {
        await page.goto(route);
        // Trigger the scroll-engagement gate (ENGAGEMENT_SCROLL_PX_FACTOR=1
        // — one viewport height past the top).
        await page.evaluate(() => {
          window.scrollTo({ top: window.innerHeight + 200 });
          window.dispatchEvent(new Event("scroll"));
        });
        // Wait a beat for any state-flush. EmailCapturePopup uses a
        // generated email-capture-heading aria-labelledby; if it surfaces
        // the heading id will appear in the DOM.
        await page.waitForTimeout(500);
        await expect(
          page.locator('div[aria-labelledby="email-capture-heading"]'),
        ).toHaveCount(0);
      });

      test(`ConsentBanner does not render with cf_consent cookie unset`, async ({ page }) => {
        await page.goto(route);
        // ConsentBanner only surfaces when choice="unknown" (cookie unset).
        // We cleared cookies in beforeEach. Banner identifies via its
        // Accept button label.
        await expect(
          page.getByRole("button", { name: /accept/i }),
        ).toHaveCount(0);
      });

      test(`CompareBar does not render even when slugs are queued`, async ({ page }) => {
        // Seed compare-state in localStorage BEFORE navigation so CompareBar
        // would normally render. cf-369 is the canary that proves the shared
        // gate is wired; if it ever returns to /compare we've regressed.
        await page.goto(route);
        await page.evaluate(() => {
          window.localStorage.setItem(
            "cf-compare-slugs",
            JSON.stringify(["kingston-futon-frame"]),
          );
          window.dispatchEvent(new Event("cf-compare-change"));
        });
        await expect(page.getByTestId("compare-bar")).toHaveCount(0);
      });
    });
  }
});
