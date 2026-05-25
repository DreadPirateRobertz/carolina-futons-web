/**
 * cf-ousj: Contact form submit E2E — asserts success state on valid submit.
 *
 * After the cf-ousj fix the contact form falls back to SMTP when the Velo
 * /_functions/contactSubmissions endpoint is unavailable (5xx / network
 * error). Both paths terminate in the same success UI, so this spec is
 * transport-agnostic — it just checks that the "Thanks — message received."
 * panel appears after a valid submission.
 *
 * Prerequisites on the target deploy:
 *   - SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS configured (required for
 *     SMTP fallback path; appointment form uses the same env vars)
 *   - TURNSTILE_SECRET_KEY absent OR TURNSTILE fully bypassed (cf-ousj removed
 *     the hard-fail guard so CAPTCHA-absent deploys proceed)
 *
 * Run with:
 *   npx playwright test e2e/contact-form-submit.spec.ts
 */

import { test, expect, type Page } from "@playwright/test";

const PAGE_TIMEOUT = 20_000;

async function gotoContact(page: Page) {
  await page.goto("/contact");
  await page.getByRole("button", { name: /send message/i }).waitFor({
    state: "visible",
    timeout: PAGE_TIMEOUT,
  });
}

test.describe("/contact — form submit (cf-ousj)", () => {
  test.setTimeout(45_000);

  test("valid submit returns success state (thanks panel, no error banner)", async ({
    page,
  }) => {
    await gotoContact(page);

    const form = page.getByRole("form", { name: /contact form/i });
    await form.getByRole("textbox", { name: /^name/i }).fill("QA Tester");
    await form.getByRole("textbox", { name: /^email/i }).fill(`e2e+cfousj-${Date.now()}@carolinafutons.test`);
    await form.getByRole("textbox", { name: /subject/i }).fill("[QA] cf-ousj contact form e2e");
    await form.getByRole("textbox", { name: /message/i }).fill(
      "Automated e2e submission from cf-ousj Playwright spec — please disregard.",
    );

    await form.getByRole("button", { name: /send message/i }).click();

    // Success panel replaces the form.
    await expect(page.getByTestId("contact-success")).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
    await expect(page.getByTestId("contact-success")).toContainText(
      /thanks.*message received/i,
    );

    // The form must be gone — no duplicate-submit risk.
    await expect(form).not.toBeVisible();
  });

  test("success panel does not show transport-error banner", async ({
    page,
  }) => {
    await gotoContact(page);

    const form = page.getByRole("form", { name: /contact form/i });
    await form.getByRole("textbox", { name: /^name/i }).fill("QA Tester");
    await form.getByRole("textbox", { name: /^email/i }).fill(`e2e+cfousj2-${Date.now()}@carolinafutons.test`);
    await form.getByRole("textbox", { name: /subject/i }).fill("[QA] cf-ousj no-error check");
    await form.getByRole("textbox", { name: /message/i }).fill(
      "Second automated e2e submission checking no error banner — please disregard.",
    );

    await form.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByTestId("contact-success")).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });

    // "We couldn't send that" banner must NOT appear.
    await expect(
      page.getByText(/we couldn't send that/i),
    ).not.toBeVisible();
  });
});
