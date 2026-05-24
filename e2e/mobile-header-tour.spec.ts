import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// melania QA mandate (2026-05-23): mobile-only header tour at 320 / 375 /
// 390 / 414 widths, post cf-1h68 + cf-t19r landing. Drive layout bugs.
//
// Approach: loose, exploratory invariants — no horizontal page overflow,
// hamburger trigger visible and tap-target ≥ 44×44 (WCAG 2.5.5 enhanced),
// header doesn't eat the entire fold, sub-nav hidden below md breakpoint
// (Tailwind md = 768px, all tour widths are well below). At each width we
// capture pre-scroll AND post-scroll screenshots + structural metrics for
// human review. Failures surface as beads, not test deletions.
//
// Lenis note: this site uses Lenis smooth-scroll (html.lenis), which
// intercepts `window.scrollTo()` and DOES NOT actually scroll the page.
// Tests must use `page.mouse.wheel()` to drive scroll — confirmed by
// direct browser probe; window.scrollTo() returns scrollY=0 even after.
// Initial version of this spec used scrollTo and false-failed the
// data-scrolled tests at every viewport.
//
// Known-failing tests are `test.fixme`d with a cfw-pqt7 pointer — those
// are real layout bugs (header icon-cluster overflow + hero-band fold
// consumption) discovered DURING the tour. They predate cf-1h68 +
// cf-t19r and are tracked separately for fix budget.

type Viewport = { name: string; width: number; height: number };

const TOUR: ReadonlyArray<Viewport> = [
  // iPhone SE 1st gen (smallest still-supported viewport)
  { name: "320×568-se1", width: 320, height: 568 },
  // iPhone SE 2nd/3rd gen, iPhone 8
  { name: "375×667-se2", width: 375, height: 667 },
  // iPhone 12/13/14 standard
  { name: "390×844-iphone13", width: 390, height: 844 },
  // iPhone 11 / XR / 14 Plus
  { name: "414×896-iphone11", width: 414, height: 896 },
];

const OUT_DIR = "playwright-report/mobile-header-tour";
fs.mkdirSync(OUT_DIR, { recursive: true });

const FINDINGS: string[] = [];
function record(msg: string) {
  FINDINGS.push(msg);
  console.log(`[mobile-header-tour] ${msg}`);
}

test.afterAll(async () => {
  fs.writeFileSync(
    path.join(OUT_DIR, "findings.txt"),
    FINDINGS.join("\n") + "\n",
  );
});

for (const vp of TOUR) {
  test.describe(`mobile-header @ ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("no horizontal overflow on home (pre-scroll)", async ({ page }, testInfo) => {
      // cfw-pqt7: header icon-cluster (HeaderMobileMenu+ThemeToggle+search+
      // account+wishlist+cart = 284px) doesn't shrink for narrow viewports,
      // forcing body.scrollWidth=432 across all tour widths. Re-enable once
      // the cluster collapses on `<md`.
      testInfo.fixme(true, "cfw-pqt7: Header.tsx icon-cluster overflows narrow mobile");
      await page.goto("/", { waitUntil: "domcontentloaded" });
      // Give Lenis + LCP image a beat to settle.
      await page.waitForTimeout(400);
      const overflow = await page.evaluate(() => ({
        bodyScrollWidth: document.body.scrollWidth,
        htmlScrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        innerWidth: window.innerWidth,
      }));
      await page.screenshot({
        path: path.join(OUT_DIR, `${vp.name}-home-prescroll.png`),
        fullPage: false,
      });
      const cap = vp.width + 1; // 1px slack for sub-pixel rounding
      const horizontalOverflow =
        overflow.bodyScrollWidth > cap || overflow.htmlScrollWidth > cap;
      if (horizontalOverflow) {
        record(
          `${vp.name} home(prescroll): horizontal overflow body=${overflow.bodyScrollWidth} html=${overflow.htmlScrollWidth} vs vp=${vp.width}`,
        );
      }
      expect(
        overflow.bodyScrollWidth,
        `body.scrollWidth > viewport width — horizontal scroll on home @ ${vp.name}`,
      ).toBeLessThanOrEqual(cap);
      expect(
        overflow.htmlScrollWidth,
        `html.scrollWidth > viewport width — horizontal scroll on home @ ${vp.name}`,
      ).toBeLessThanOrEqual(cap);
    });

    test("hamburger trigger is visible + ≥ 44×44 (WCAG tap target)", async ({
      page,
    }) => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(300);
      const trigger = page.getByRole("button", {
        name: /open navigation menu/i,
      });
      await expect(trigger).toBeVisible({ timeout: 3000 });
      const box = await trigger.boundingBox();
      expect(box, "hamburger has no bounding box").not.toBeNull();
      if (!box) return;
      if (box.width < 44 || box.height < 44) {
        record(
          `${vp.name}: hamburger tap-target ${box.width.toFixed(1)}×${box.height.toFixed(1)} below WCAG 2.5.5 (44×44)`,
        );
      }
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      // Also: trigger must be inside the viewport (not off-screen-clipped).
      expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 1);
      expect(box.x).toBeGreaterThanOrEqual(0);
    });

    test("desktop nav + sub-nav are hidden below md breakpoint", async ({
      page,
    }) => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(300);
      // Sub-nav uses `hidden h-cf-header-sub items-center md:flex` — at <768px
      // it must not occupy space (display:none). Same story for the desktop
      // primary nav (which lives inside the main row under `hidden md:flex`).
      const subNavDisplay = await page.evaluate(() => {
        const el = document.querySelector(
          "[data-slot='site-header-sub']",
        ) as HTMLElement | null;
        return el ? window.getComputedStyle(el).display : null;
      });
      const primaryNavDisplay = await page.evaluate(() => {
        const el = document.querySelector(
          'nav[aria-label="Primary"]',
        ) as HTMLElement | null;
        return el ? window.getComputedStyle(el).display : null;
      });
      if (subNavDisplay && subNavDisplay !== "none") {
        record(
          `${vp.name}: sub-nav computed display=${subNavDisplay} — should be 'none' below md`,
        );
      }
      if (primaryNavDisplay && primaryNavDisplay !== "none") {
        record(
          `${vp.name}: primary-nav computed display=${primaryNavDisplay} — should be 'none' below md`,
        );
      }
      expect(subNavDisplay).toBe("none");
      expect(primaryNavDisplay).toBe("none");
    });

    test("header doesn't consume > 60% of fold on home (pre-scroll)", async ({
      page,
    }, testInfo) => {
      // cfw-pqt7: home hero band `min-h-[440px]` plus announce+main makes
      // the header eat 65-110% of mobile folds (110% at 320×568, header
      // taller than viewport). Re-enable once the hero floor is reduced
      // on `<md` or the band is gated to wider viewports on home.
      testInfo.fixme(true, "cfw-pqt7: Home hero band consumes mobile fold");
      // cfw-3t9 reclaimed announce 60→44 to give the hero band fold. If the
      // unscrolled header (announce + main row + home-hero band) exceeds
      // 60% of the viewport height on mobile, the fold is too occupied to
      // reach product CTAs — a layout regression worth flagging.
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(400);
      const header = await page.evaluate(() => {
        const el = document.querySelector(
          "[data-slot='site-header']",
        ) as HTMLElement | null;
        return el ? el.getBoundingClientRect().height : null;
      });
      expect(header, "header element missing").not.toBeNull();
      if (header == null) return;
      const pct = (header / vp.height) * 100;
      if (pct > 60) {
        record(
          `${vp.name} home(prescroll): header consumes ${pct.toFixed(1)}% of fold (${header}px / ${vp.height}px)`,
        );
      }
      expect(
        pct,
        `header eats ${pct.toFixed(1)}% of fold @ ${vp.name} — > 60% threshold`,
      ).toBeLessThanOrEqual(60);
    });

    test("scrolled-state shrinks header + hero collapses (cf-1h68 visual)", async ({
      page,
    }) => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(400);
      const before = await page.evaluate(() => {
        const el = document.querySelector(
          "[data-slot='site-header']",
        ) as HTMLElement | null;
        const hero = document.querySelector(
          '[data-testid="site-header-hero"]',
        ) as HTMLElement | null;
        return {
          headerH: el?.getBoundingClientRect().height ?? null,
          heroH: hero?.getBoundingClientRect().height ?? null,
          scrolled: el?.getAttribute("data-scrolled"),
        };
      });
      // Scroll past SCROLL_ENTER_PX (80) — must use mouse.wheel because
      // Lenis (html.lenis) intercepts window.scrollTo(). Overshoot for
      // safety; mouse.wheel resolves to a real scroll event that Lenis
      // tween + the header's rAF-throttled handler both process.
      await page.mouse.wheel(0, 300);
      // Wait for the rAF-throttled state update + Lenis tween + 300ms
      // header transition.
      await page.waitForTimeout(800);
      await page.screenshot({
        path: path.join(OUT_DIR, `${vp.name}-home-scrolled.png`),
        fullPage: false,
      });
      const after = await page.evaluate(() => {
        const el = document.querySelector(
          "[data-slot='site-header']",
        ) as HTMLElement | null;
        const hero = document.querySelector(
          '[data-testid="site-header-hero"]',
        ) as HTMLElement | null;
        return {
          headerH: el?.getBoundingClientRect().height ?? null,
          heroH: hero?.getBoundingClientRect().height ?? null,
          scrolled: el?.getAttribute("data-scrolled"),
        };
      });
      // Sanity: header marks itself as scrolled, hero collapses to ~0px.
      expect(after.scrolled, `data-scrolled didn't flip @ ${vp.name}`).toBe(
        "true",
      );
      if (before.headerH && after.headerH) {
        const shrunk = before.headerH - after.headerH;
        if (shrunk < 50) {
          record(
            `${vp.name} scrolled: header only shrank ${shrunk.toFixed(0)}px (${before.headerH}→${after.headerH}) — hero collapse may have regressed`,
          );
        }
      }
      // hero band should collapse to max-h-0 → height ~0px when scrolled.
      if (after.heroH != null) {
        expect(
          after.heroH,
          `hero band did not collapse @ ${vp.name} — ${after.heroH}px after scroll`,
        ).toBeLessThan(10);
      }
    });

    test("post-scroll: no NEW horizontal overflow introduced by header shrink", async ({
      page,
    }, testInfo) => {
      // cfw-pqt7: same icon-cluster bug as the pre-scroll case — post-
      // scroll overflow is identical in source because the icon cluster
      // doesn't change width on scroll. Re-enable alongside Bug A.
      testInfo.fixme(true, "cfw-pqt7: Header.tsx icon-cluster overflows narrow mobile");
      // The cf-1h68 fix removes max-height/padding/font-size from the
      // transition list and lets layout classes SNAP. A snap shouldn't
      // create overflow, but a mobile-only edge case (e.g. announce-bar
      // CTA that wraps differently after the hero band's gradient layer
      // is gone) is exactly what melania flagged as worth checking.
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(400);
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(800);
      const overflow = await page.evaluate(() => ({
        bodyScrollWidth: document.body.scrollWidth,
        htmlScrollWidth: document.documentElement.scrollWidth,
      }));
      const cap = vp.width + 1;
      if (
        overflow.bodyScrollWidth > cap ||
        overflow.htmlScrollWidth > cap
      ) {
        record(
          `${vp.name} home(scrolled): horizontal overflow body=${overflow.bodyScrollWidth} html=${overflow.htmlScrollWidth} vs vp=${vp.width}`,
        );
      }
      expect(overflow.bodyScrollWidth).toBeLessThanOrEqual(cap);
      expect(overflow.htmlScrollWidth).toBeLessThanOrEqual(cap);
    });

    test("PLP page header tour — /shop/futon-frames (no hero band path)", async ({
      page,
    }, testInfo) => {
      // cfw-pqt7: PLP path has no hero band but the header icon-cluster
      // still overflows on `<md`. Re-enable alongside Bug A.
      testInfo.fixme(true, "cfw-pqt7: Header.tsx icon-cluster overflows narrow mobile");
      // PDP / PLP pages don't render the home hero band — so the header
      // is just announce + main + (no hero) + sub-nav. Different mix of
      // chrome elements, different potential overflow surfaces.
      await page.goto("/shop/futon-frames", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      await page.screenshot({
        path: path.join(OUT_DIR, `${vp.name}-plp-prescroll.png`),
        fullPage: false,
      });
      const overflow = await page.evaluate(() => ({
        bodyScrollWidth: document.body.scrollWidth,
        htmlScrollWidth: document.documentElement.scrollWidth,
      }));
      const cap = vp.width + 1;
      if (
        overflow.bodyScrollWidth > cap ||
        overflow.htmlScrollWidth > cap
      ) {
        record(
          `${vp.name} plp(prescroll): horizontal overflow body=${overflow.bodyScrollWidth} html=${overflow.htmlScrollWidth} vs vp=${vp.width}`,
        );
      }
      expect(overflow.bodyScrollWidth).toBeLessThanOrEqual(cap);
      expect(overflow.htmlScrollWidth).toBeLessThanOrEqual(cap);
    });
  });
}
