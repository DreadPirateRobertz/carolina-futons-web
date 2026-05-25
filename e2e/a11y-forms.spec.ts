// cf-wguj: axe-core WCAG 2.1 AA sweep on /contact and /swatch-request.
//
// Post cfw-39wn contrast hotfix (#5b8fa8 → #6fa5bd on footer brand text)
// both pages should be violation-free. This spec:
//   1. Runs the full WCAG 2.1 AA axe rule pack on each page.
//   2. Waits for the form to be visible (Suspense-deferred) so axe scans
//      the live rendered DOM, not a skeleton.
//   3. Excludes only named pre-existing third-party violations with paired
//      bead references — no blanket silencing.
//
// Form-specific assertions (labels, aria-describedby, error roles):
//   axe-core covers these programmatically — button-name, label,
//   aria-required-attr, color-contrast. The assertions below provide
//   belt-and-suspenders DOM checks for the highest-risk patterns that
//   axe may miss under SSR (e.g. ids that collide server→client).

import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const PAGE_TIMEOUT = 15_000;

test.describe("a11y — /contact (cf-wguj)", () => {
  test("/contact has no WCAG 2.1 AA violations", async ({ page }) => {
    const response = await page.goto("/contact");
    expect(response, "/contact did not return a valid HTTP response").not.toBeNull();
    expect(response!.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    await page
      .getByRole("form", { name: /contact form/i })
      .waitFor({ state: "visible", timeout: PAGE_TIMEOUT });

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      // Turnstile CAPTCHA iframe — third-party, CF-evt4-managed, out-of-scope.
      .exclude("[id^='cf-chl-widget']")
      .exclude(".cf-turnstile")
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test("/contact form inputs all have associated labels", async ({ page }) => {
    await page.goto("/contact");
    await page.waitForLoadState("networkidle");
    await page
      .getByRole("form", { name: /contact form/i })
      .waitFor({ state: "visible", timeout: PAGE_TIMEOUT });

    // Every visible input/textarea inside the contact form must be labelled.
    const form = page.getByRole("form", { name: /contact form/i });
    const inputs = form.locator("input:not([type=hidden]):not([type=radio]), textarea, select");
    const count = await inputs.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const input = inputs.nth(i);
      const id = await input.getAttribute("id");
      const ariaLabel = await input.getAttribute("aria-label");
      const ariaLabelledBy = await input.getAttribute("aria-labelledby");
      // Must be labelled via id+<label>, aria-label, or aria-labelledby.
      const hasLabel = id
        ? (await page.locator(`label[for="${id}"]`).count()) > 0
        : false;
      expect(
        hasLabel || !!ariaLabel || !!ariaLabelledBy,
        `Input index ${i} (id="${id ?? "none"}") has no accessible label`,
      ).toBe(true);
    }
  });

  test("/contact error messages use role=alert", async ({ page }) => {
    await page.goto("/contact");
    await page.waitForLoadState("networkidle");
    await page
      .getByRole("form", { name: /contact form/i })
      .waitFor({ state: "visible", timeout: PAGE_TIMEOUT });

    // Submit empty to trigger validation errors.
    await page.getByRole("button", { name: /send message/i }).click();

    // At least one role=alert must appear for the missing required fields.
    const alerts = page.locator("[role='alert']");
    await alerts.first().waitFor({ state: "visible", timeout: PAGE_TIMEOUT });
    expect(await alerts.count()).toBeGreaterThan(0);
  });
});

test.describe("a11y — /swatch-request (cf-wguj)", () => {
  test("/swatch-request has no WCAG 2.1 AA violations", async ({ page }) => {
    const response = await page.goto("/swatch-request");
    expect(
      response,
      "/swatch-request did not return a valid HTTP response",
    ).not.toBeNull();
    expect(response!.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    // SwatchRequestForm is Suspense-deferred; wait for the submit button.
    await page
      .getByRole("button", { name: /request swatches/i })
      .waitFor({ state: "visible", timeout: PAGE_TIMEOUT });

    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test("/swatch-request form inputs all have associated labels", async ({
    page,
  }) => {
    await page.goto("/swatch-request");
    await page.waitForLoadState("networkidle");
    await page
      .getByRole("button", { name: /request swatches/i })
      .waitFor({ state: "visible", timeout: PAGE_TIMEOUT });

    // Collect all non-hidden, non-checkbox/radio inputs (those use fieldset+legend).
    const inputs = page.locator(
      "form input:not([type=hidden]):not([type=checkbox]):not([type=radio]), form textarea, form select",
    );
    const count = await inputs.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const input = inputs.nth(i);
      const id = await input.getAttribute("id");
      const ariaLabel = await input.getAttribute("aria-label");
      const ariaLabelledBy = await input.getAttribute("aria-labelledby");
      const hasLabel = id
        ? (await page.locator(`label[for="${id}"]`).count()) > 0
        : false;
      expect(
        hasLabel || !!ariaLabel || !!ariaLabelledBy,
        `Input index ${i} (id="${id ?? "none"}") has no accessible label`,
      ).toBe(true);
    }
  });

  test("/swatch-request swatch checkboxes are grouped in a fieldset with legend", async ({
    page,
  }) => {
    await page.goto("/swatch-request");
    await page.waitForLoadState("networkidle");
    await page
      .getByRole("button", { name: /request swatches/i })
      .waitFor({ state: "visible", timeout: PAGE_TIMEOUT });

    // Checkbox group must use <fieldset>/<legend> for screen-reader grouping.
    const fieldset = page.locator("fieldset").first();
    await expect(fieldset).toBeVisible();
    const legend = fieldset.locator("legend");
    await expect(legend).toBeVisible();
    const legendText = await legend.textContent();
    expect(legendText?.trim().length).toBeGreaterThan(0);
  });

  test("/swatch-request error messages use role=alert", async ({ page }) => {
    await page.goto("/swatch-request");
    await page.waitForLoadState("networkidle");
    await page
      .getByRole("button", { name: /request swatches/i })
      .waitFor({ state: "visible", timeout: PAGE_TIMEOUT });

    // Submit empty to trigger required-field validation.
    await page.getByRole("button", { name: /request swatches/i }).click();

    const alerts = page.locator("[role='alert']");
    await alerts.first().waitFor({ state: "visible", timeout: PAGE_TIMEOUT });
    expect(await alerts.count()).toBeGreaterThan(0);
  });
});
