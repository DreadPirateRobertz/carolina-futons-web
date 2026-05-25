import { test, expect, type ConsoleMessage } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGE_TIMEOUT = 20_000;
const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

// ── /privacy ──────────────────────────────────────────────────────────────────

test.describe("/privacy page — smoke", () => {
  test.setTimeout(35_000);

  test("GET /privacy returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/privacy", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 is 'Privacy Policy'", async ({ page }) => {
    await page.goto("/privacy", { timeout: PAGE_TIMEOUT });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(h1).toContainText(/^privacy policy$/i);
  });

  test("page title is 'Privacy Policy — Carolina Futons'", async ({ page }) => {
    await page.goto("/privacy", { timeout: PAGE_TIMEOUT });
    await expect(page).toHaveTitle(/privacy policy.*carolina futons/i, {
      timeout: PAGE_TIMEOUT,
    });
  });

  test("'Information we collect' section is visible", async ({ page }) => {
    await page.goto("/privacy", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("heading", { name: /information we collect/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("page loads with no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err: Error) => errors.push(err.message));
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/privacy", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });

  test("/privacy has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/privacy", { timeout: PAGE_TIMEOUT });
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();
    expect(results.violations).toEqual([]);
  });
});

// ── /terms ────────────────────────────────────────────────────────────────────

test.describe("/terms page — smoke", () => {
  test.setTimeout(35_000);

  test("GET /terms returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/terms", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 is 'Terms of Service'", async ({ page }) => {
    await page.goto("/terms", { timeout: PAGE_TIMEOUT });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(h1).toContainText(/^terms of service$/i);
  });

  test("page title is 'Terms of Service — Carolina Futons'", async ({
    page,
  }) => {
    await page.goto("/terms", { timeout: PAGE_TIMEOUT });
    await expect(page).toHaveTitle(/terms of service.*carolina futons/i, {
      timeout: PAGE_TIMEOUT,
    });
  });

  test("'Orders and pricing' section is visible", async ({ page }) => {
    await page.goto("/terms", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("heading", { name: /orders and pricing/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("page loads with no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err: Error) => errors.push(err.message));
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/terms", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });

  test("/terms has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/terms", { timeout: PAGE_TIMEOUT });
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();
    expect(results.violations).toEqual([]);
  });
});

// ── /accessibility ────────────────────────────────────────────────────────────

test.describe("/accessibility page — smoke", () => {
  test.setTimeout(35_000);

  test("GET /accessibility returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/accessibility", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 is 'Accessibility'", async ({ page }) => {
    await page.goto("/accessibility", { timeout: PAGE_TIMEOUT });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(h1).toContainText(/^accessibility$/i);
  });

  test("page title is 'Accessibility — Carolina Futons'", async ({ page }) => {
    await page.goto("/accessibility", { timeout: PAGE_TIMEOUT });
    await expect(page).toHaveTitle(/accessibility.*carolina futons/i, {
      timeout: PAGE_TIMEOUT,
    });
  });

  test("'What we do' section is visible", async ({ page }) => {
    await page.goto("/accessibility", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("heading", { name: /what we do/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("contact email link is present and has mailto href", async ({ page }) => {
    await page.goto("/accessibility", { timeout: PAGE_TIMEOUT });
    const emailLink = page
      .getByRole("link", { name: /carolinafutons@gmail\.com/i })
      .first();
    await expect(emailLink).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(emailLink).toHaveAttribute(
      "href",
      "mailto:carolinafutons@gmail.com",
    );
  });

  test("page loads with no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err: Error) => errors.push(err.message));
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/accessibility", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });

  test("/accessibility has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/accessibility", { timeout: PAGE_TIMEOUT });
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
