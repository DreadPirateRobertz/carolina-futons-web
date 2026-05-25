import { test, expect, type ConsoleMessage } from "@playwright/test";

const PAGE_TIMEOUT = 20_000;

test.describe("/faq page — smoke", () => {
  test.setTimeout(35_000);

  test("GET /faq returns HTTP 200", async ({ page }) => {
    const res = await page.goto("/faq", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
  });

  test("h1 is 'Frequently asked questions'", async ({ page }) => {
    await page.goto("/faq", { timeout: PAGE_TIMEOUT });
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(h1).toContainText(/frequently asked questions/i);
  });

  test("page title is 'FAQ — Carolina Futons'", async ({ page }) => {
    await page.goto("/faq", { timeout: PAGE_TIMEOUT });
    await expect(page).toHaveTitle(/faq.*carolina futons/i, {
      timeout: PAGE_TIMEOUT,
    });
  });

  test("at least one FAQ accordion item is present", async ({ page }) => {
    await page.goto("/faq", { timeout: PAGE_TIMEOUT });
    // FaqBrowser renders <details>/<summary> per FAQ item
    const accordionItems = page.locator("details");
    await expect(accordionItems.first()).toBeAttached({ timeout: PAGE_TIMEOUT });
    const count = await accordionItems.count();
    expect(count).toBeGreaterThanOrEqual(1);
  });

  test("FAQ accordion opens on click", async ({ page }) => {
    await page.goto("/faq", { timeout: PAGE_TIMEOUT });
    const firstItem = page.locator("details").first();
    await expect(firstItem).toBeAttached({ timeout: PAGE_TIMEOUT });
    // Click the summary to open
    await firstItem.locator("summary").click();
    await expect(firstItem).toHaveAttribute("open", { timeout: PAGE_TIMEOUT });
  });

  test("FAQPage JSON-LD schema script is present", async ({ page }) => {
    await page.goto("/faq", { timeout: PAGE_TIMEOUT });
    // JsonLd component emits an inline <script id="jsonld-faq" type="application/ld+json">
    const jsonLd = page.locator('#jsonld-faq');
    await expect(jsonLd).toBeAttached({ timeout: PAGE_TIMEOUT });
    const content = await jsonLd.textContent();
    expect(content).toContain('"@type":"FAQPage"');
  });

  test("page loads with no console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    page.on("pageerror", (err: Error) => errors.push(err.message));

    await page.goto("/faq", { timeout: PAGE_TIMEOUT });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    expect(errors, `Console errors: ${errors.join("; ")}`).toHaveLength(0);
  });
});
