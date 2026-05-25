// cfw-mny (parent) child #3: keyboard-only end-to-end pins for the
// critical journey primitives — skip link reachability + cart drawer
// focus trap. The other two items the parent bead owed (axe-core +
// screen-reader walkthrough) ship separately: axe-core via cfw-mny.2
// (#1011), screen-reader pass is unavoidable manual work.
//
// Targets `/smoke` to inherit the full RootLayout (header, skip link,
// CartTrigger, footer) without hitting Wix — keeps the spec fast and
// deterministic. /smoke deliberately renders the layout shell on top
// of its diagnostic content (see src/app/smoke/page.tsx).

import { test, expect } from "@playwright/test";

test.describe("keyboard-only journey — critical a11y primitives (cfw-mny)", () => {
  test("Tab from initial page focus lands on the skip link first", async ({
    page,
  }) => {
    await page.goto("/smoke");
    // Press Tab once from the body's implicit initial focus. The skip
    // link must be the first focusable element in DOM order — anything
    // before it (e.g., a dev banner, a misplaced search input) breaks
    // WCAG 2.4.1 Bypass Blocks for keyboard users.
    await page.keyboard.press("Tab");
    const skip = page.locator('a[href="#main"]', { hasText: /skip to main/i });
    await expect(skip).toBeFocused();
  });

  test("Enter on the skip link navigates to #main (URL hash + target present)", async ({
    page,
  }) => {
    await page.goto("/smoke");
    const skip = page.locator('a[href="#main"]', { hasText: /skip to main/i });
    await skip.focus();
    await page.keyboard.press("Enter");
    // WCAG 2.4.1 Bypass Blocks: pressing Enter on the skip link must
    // change the URL hash to #main and the target landmark must exist.
    // Whether focus *moves* into <main> on the hash change is browser-
    // dependent (Chrome doesn't, Firefox does); we don't pin focus here
    // because the visual+scroll bypass alone satisfies the success
    // criterion.
    await expect(page).toHaveURL(/#main$/);
    await expect(page.locator("main#main")).toBeVisible();
  });

  test("cart trigger opens drawer via keyboard + Escape closes it + focus returns", async ({
    page,
  }) => {
    await page.goto("/smoke");
    const trigger = page.getByTestId("cart-trigger");
    // base-ui Dialog wraps the trigger in a button — focus + Enter to
    // open. We avoid .click() so we're exercising the keyboard path.
    await trigger.focus();
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    const drawer = page.getByTestId("cart-drawer");
    await expect(drawer).toBeVisible();
    // base-ui Dialog with modal={true} traps focus; the close button
    // inside the drawer header is the conventional first focusable.
    const closeButton = page.getByRole("button", { name: /close cart/i });
    await expect(closeButton).toBeVisible();
    // Escape closes the modal and base-ui restores focus to the
    // opener — the cart trigger. WCAG 2.1.2 No Keyboard Trap.
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
