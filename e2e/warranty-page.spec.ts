import { test, expect, type ConsoleMessage } from "@playwright/test";

const PAGE_TIMEOUT = 20_000;

test.describe("/warranty page — smoke", () => {
  test.setTimeout(35_000);

  test("GET /warranty returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/warranty", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 shows the 15-year warranty headline", async ({ page }) => {
    await page.goto("/warranty", { timeout: PAGE_TIMEOUT });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(h1).toContainText(/15.year warranty/i);
  });

  test("page title is 'Warranty — Carolina Futons'", async ({ page }) => {
    await page.goto("/warranty", { timeout: PAGE_TIMEOUT });
    await expect(page).toHaveTitle(/warranty.*carolina futons/i, {
      timeout: PAGE_TIMEOUT,
    });
  });

  test("'What the warranty covers' section is visible", async ({ page }) => {
    await page.goto("/warranty", { timeout: PAGE_TIMEOUT });
    await expect(
      page.getByRole("heading", { name: /what the warranty covers/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("'Common warranty questions' FAQ section is present", async ({
    page,
  }) => {
    await page.goto("/warranty", { timeout: PAGE_TIMEOUT });
    const faqHeading = page.getByRole("heading", {
      name: /common warranty questions/i,
    });
    await expect(faqHeading).toBeVisible({ timeout: PAGE_TIMEOUT });
    // FAQs render as <dl> term/definition pairs — scope to the section that
    // follows the heading so page-global <dt> elements (nav, footer) don't
    // inflate the count.
    const terms = faqHeading.locator("~ dl dt");
    const count = await terms.count();
    expect(count).toBeGreaterThanOrEqual(3);
  });

  test("contact email link is present in filing-a-claim section", async ({
    page,
  }) => {
    await page.goto("/warranty", { timeout: PAGE_TIMEOUT });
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

    await page.goto("/warranty", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });
});
