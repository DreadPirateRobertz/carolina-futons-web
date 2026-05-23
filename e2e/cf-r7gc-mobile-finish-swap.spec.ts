/**
 * cf-r7gc — Mobile Finish swap regression pin.
 *
 * Background:
 *   godfrey QA tour 2026-05-22 (crew/godfrey/qa-pdp-tour-2026-05-22.md)
 *   reported the PDP hero `[data-testid="pdp-main-image"]` failed to
 *   update on mobile (390×844) after clicking a non-default Finish
 *   radio on /products/solstice-futon-frame and /products/murphy-cabinet-express.
 *   The URL updated correctly (?finish=Chocolate / ?finish=Provence) but the
 *   hero src stayed at the catalog default. Desktop (1280×800) worked.
 *
 *   morgott + godfrey re-test 2026-05-23 could NOT reproduce — both
 *   products swap within 100ms across both viewports. cf-r7gc closed as
 *   "appears resolved, no commit attributable, suspected Wix data fix
 *   during cf-flmv sweep" (productOptions[*].choices[*].media populated
 *   for these two products after godfrey's tour). See:
 *     crew/morgott/cf-r7gc-investigation-2026-05-23.md
 *
 * Why this spec:
 *   Defensive regression pin. If a future Wix data shift or PDP refactor
 *   re-breaks the finish-swap → hero-update wiring on either product or
 *   either viewport, this spec fails with clear product+viewport
 *   diagnostics rather than silently shipping broken UX.
 *
 * Robustness notes:
 *   - Uses expect.poll() with explicit intervals [100,200,400,800,1500]ms
 *     instead of a single-probe-at-Nms. Catches the update at whatever
 *     cadence the page actually delivers — robust against CDN latency
 *     variance that originally raced godfrey's 800ms single-probe.
 *   - Asserts URL change FIRST, then hero src. Separates VariantPicker
 *     onChange wiring (state update) from image-derivation (src update).
 *     If URL updates but src doesn't, failure surface is unambiguous.
 *   - Uses 7-char Wix media-id fragments rather than full URLs. Robust
 *     against the Next.js `/_next/image?url=…&w=…&q=…` wrapper, query-
 *     param drift, and CDN host swaps.
 *   - Desktop runs as always-pass control. A mobile-only failure names
 *     the viewport in the assertion message.
 */

import { test, expect } from "@playwright/test";

type Probe = {
  slug: string;
  initialSrcFragment: string;
  finishLabel: string;
  expectedSrcFragment: string;
};

// 7-char fragments are pinned against the Wix media IDs verified
// 2026-05-23 (see crew/morgott/cf-r7gc-investigation-2026-05-23.md). If
// the catalog re-publishes these products with new media IDs, update
// these constants — the test failure message will identify which fragment
// drifted.
const PROBES: Probe[] = [
  {
    slug: "solstice-futon-frame",
    initialSrcFragment: "7f53bbc",
    finishLabel: "Chocolate",
    expectedSrcFragment: "3e2e8bf",
  },
  {
    slug: "murphy-cabinet-express",
    initialSrcFragment: "9be3421",
    finishLabel: "Provence",
    expectedSrcFragment: "1f4c2f2",
  },
];

const VIEWPORTS = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

test.describe("cf-r7gc — PDP Finish swap regression pin", () => {
  for (const vp of VIEWPORTS) {
    for (const probe of PROBES) {
      test(`${probe.slug} Finish:${probe.finishLabel} @ ${vp.name} ${vp.width}×${vp.height}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(`/products/${probe.slug}`);

        const main = page.getByTestId("pdp-main-image");
        await expect(main).toBeVisible();

        // Sanity: initial src contains the catalog-default fragment.
        const initial = await main.getAttribute("src");
        expect(initial, `${probe.slug}: initial src missing`).toBeTruthy();
        expect(
          initial!,
          `${probe.slug} @ ${vp.name}: expected initial src to contain "${probe.initialSrcFragment}" (catalog default), got: ${initial}`,
        ).toContain(probe.initialSrcFragment);

        // Click the Finish radio.
        await page
          .getByRole("radio", { name: `Finish: ${probe.finishLabel}` })
          .click();

        // URL must update — separates VariantPicker onChange from image
        // derivation. If URL never updates, the failure points at the
        // radio click wiring, not at PdpGallery / getSelectedImageUrl.
        await expect(page).toHaveURL(
          new RegExp(`finish=${probe.finishLabel}`, "i"),
        );

        // Hero src must update to the variant image. Poll covers CDN
        // latency variance — cf-r7gc's original 800ms-single-probe failure
        // shape is exactly what expect.poll defends against.
        await expect
          .poll(async () => main.getAttribute("src"), {
            message: `${probe.slug} @ ${vp.name}: expected hero src to contain "${probe.expectedSrcFragment}" within 3000ms of Finish:${probe.finishLabel} click`,
            timeout: 3000,
            intervals: [100, 200, 400, 800, 1500],
          })
          .toContain(probe.expectedSrcFragment);
      });
    }
  }
});
