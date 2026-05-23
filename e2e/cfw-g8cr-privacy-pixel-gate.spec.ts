// cfw-g8cr: Playwright spec — third-party pixels (GA4 / Meta / Pinterest /
// TikTok) must NOT load on member-identifiable routes.
//
// Stilgar directive (2026-05-22). Each pixel renders a <script> tag with a
// recognizable src or inline body when active; this spec asserts ZERO
// pixel scripts present in the rendered DOM for every privacy route.
//
// Pairs with the unit suite at src/__tests__/cfw-g8cr-privacy-pixel-gate.test.tsx
// — units assert per-pixel gate wiring (vi.mock controllable), this spec
// asserts the rendered contract on the real Next.js shell.

import { test, expect } from "@playwright/test";

// Mirrors PRIVACY_EXCLUDED_ROUTES + PRIVACY_EXCLUDED_PREFIXES in the hook
// module. Kept as literals so a refactor of the source constant must also
// touch this spec — surfaces the change.
const PRIVACY_ROUTES = [
  "/account",
  "/account/forgot-password",
  "/signup",
  "/dashboard",
  "/dashboard/orders",
] as const;

// Substrings unique to each third-party loader URL. If any of these strings
// appear inside a <script src> or inline <script> body, that pixel has
// loaded — fail the test.
const PIXEL_SCRIPT_SIGNATURES = [
  "googletagmanager.com/gtag/js", // GA4
  "connect.facebook.net/en_US/fbevents.js", // Meta Pixel
  "s.pinimg.com/ct/core.js", // Pinterest Tag
  "analytics.tiktok.com/i18n/pixel/events.js", // TikTok Pixel
] as const;

test.describe("cfw-g8cr: privacy pixel gate", () => {
  for (const route of PRIVACY_ROUTES) {
    test(`no third-party pixel scripts on ${route}`, async ({ page }) => {
      await page.goto(route);
      // Wait for client hydration so any Script({strategy:"afterInteractive"})
      // would have had its chance to inject.
      await page.waitForLoadState("domcontentloaded");
      await page.waitForTimeout(500);

      const allScriptText = await page.evaluate(() => {
        const nodes = Array.from(document.querySelectorAll("script"));
        return nodes
          .map((n) => (n.getAttribute("src") ?? "") + "\n" + (n.textContent ?? ""))
          .join("\n---\n");
      });

      for (const sig of PIXEL_SCRIPT_SIGNATURES) {
        expect(
          allScriptText.includes(sig),
          `Pixel script signature "${sig}" found on privacy route ${route} — gate regressed`,
        ).toBe(false);
      }
    });
  }
});
