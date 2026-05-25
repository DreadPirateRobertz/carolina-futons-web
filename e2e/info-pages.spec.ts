import { test, expect, type ConsoleMessage } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const PAGE_TIMEOUT = 20_000;
const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

// ── /returns ──────────────────────────────────────────────────────────────────

test.describe("/returns page — smoke", () => {
  test.setTimeout(35_000);

  test("GET /returns returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/returns", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 shows 'Returns'", async ({ page }) => {
    await page.goto("/returns", { timeout: PAGE_TIMEOUT });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(h1).toContainText(/^returns$/i);
  });

  test("page title is 'Returns — Carolina Futons'", async ({ page }) => {
    await page.goto("/returns", { timeout: PAGE_TIMEOUT });
    await expect(page).toHaveTitle(/returns.*carolina futons/i, {
      timeout: PAGE_TIMEOUT,
    });
  });

  test("'The return window' section is visible", async ({ page }) => {
    await page.goto("/returns", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("heading", { name: /the return window/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("'Common returns questions' FAQ section is present", async ({
    page,
  }) => {
    await page.goto("/returns", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("heading", { name: /common returns questions/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("contact email link is present", async ({ page }) => {
    await page.goto("/returns", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("link", { name: /carolinafutons@gmail\.com/i }).first(),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("page loads with no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err: Error) => errors.push(err.message));

    await page.goto("/returns", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });

  test("/returns has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/returns", { timeout: PAGE_TIMEOUT });
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();
    expect(results.violations).toEqual([]);
  });
});

// ── /financing ────────────────────────────────────────────────────────────────

test.describe("/financing page — smoke", () => {
  test.setTimeout(35_000);

  test("GET /financing returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/financing", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 is '0% APR Financing'", async ({ page }) => {
    await page.goto("/financing", { timeout: PAGE_TIMEOUT });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(h1).toContainText(/0%\s*apr\s*financing/i);
  });

  test("page title is 'Financing — Carolina Futons'", async ({ page }) => {
    await page.goto("/financing", { timeout: PAGE_TIMEOUT });
    await expect(page).toHaveTitle(/financing.*carolina futons/i, {
      timeout: PAGE_TIMEOUT,
    });
  });

  test("'How it works' section is visible", async ({ page }) => {
    await page.goto("/financing", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("heading", { name: /how it works/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("'Common financing questions' FAQ section is present", async ({
    page,
  }) => {
    await page.goto("/financing", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("heading", { name: /common financing questions/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("contact email link is present", async ({ page }) => {
    await page.goto("/financing", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("link", { name: /carolinafutons@gmail\.com/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("page loads with no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err: Error) => errors.push(err.message));

    await page.goto("/financing", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });

  test("/financing has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/financing", { timeout: PAGE_TIMEOUT });
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();
    expect(results.violations).toEqual([]);
  });
});

// ── /shipping ─────────────────────────────────────────────────────────────────

test.describe("/shipping page — smoke", () => {
  test.setTimeout(35_000);

  test("GET /shipping returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/shipping", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 is 'Shipping'", async ({ page }) => {
    await page.goto("/shipping", { timeout: PAGE_TIMEOUT });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(h1).toContainText(/^shipping$/i);
  });

  test("page title is 'Shipping — Carolina Futons'", async ({ page }) => {
    await page.goto("/shipping", { timeout: PAGE_TIMEOUT });
    await expect(page).toHaveTitle(/shipping.*carolina futons/i, {
      timeout: PAGE_TIMEOUT,
    });
  });

  test("lead-times section is visible", async ({ page }) => {
    await page.goto("/shipping", { timeout: PAGE_TIMEOUT });
    await expect(
      page.locator("[aria-labelledby='shipping-lead-times']"),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("contact email link is present", async ({ page }) => {
    await page.goto("/shipping", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("link", { name: /carolinafutons@gmail\.com/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("page loads with no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err: Error) => errors.push(err.message));

    await page.goto("/shipping", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });

  test("/shipping has no WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/shipping", { timeout: PAGE_TIMEOUT });
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_AA_TAGS)
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
