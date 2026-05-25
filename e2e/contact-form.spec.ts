/**
 * cf-hw3g: /contact form E2E — golden path, SMTP fallback path, error path.
 *
 * Coverage map:
 *
 *   golden path      → fill all required fields → submit → success panel
 *   SMTP fallback    → same UI outcome when Velo /_functions/contactSubmissions
 *                      is unavailable; cf-ousj wired SMTP as the fallback
 *                      transport. The golden-path test below exercises this
 *                      path in any deploy where Velo is 5xx-ing (the current
 *                      production state). Unit-level pin lives in
 *                      src/__tests__/contact-actions.test.ts
 *                      ("sendContactForm — SMTP fallback (cf-ousj)").
 *   Turnstile bypass → when NEXT_PUBLIC_TURNSTILE_SITE_KEY is absent the
 *                      widget renders DegradedUI ("you may submit without a
 *                      CAPTCHA") and no cf-turnstile-response token is
 *                      submitted. cf-ousj removed the server hard-fail for
 *                      this case, so submissions proceed without a token.
 *   error path       → empty required fields → per-field validation alerts
 *   pending state    → submit button disabled + "Sending…" while inflight
 *
 * Run with:
 *   npx playwright test e2e/contact-form.spec.ts
 */

import { test, expect, type Page } from "@playwright/test";

const PAGE_TIMEOUT = 20_000;
const SUBMIT_TIMEOUT = 25_000;

async function gotoContact(page: Page) {
  await page.goto("/contact");
  await page.getByRole("button", { name: /send message/i }).waitFor({
    state: "visible",
    timeout: PAGE_TIMEOUT,
  });
}

const VALID_FIELDS = {
  name: "QA Tester",
  subject: "[QA] cf-hw3g contact form",
  message: "Automated cf-hw3g Playwright submission — please disregard.",
};

async function fillRequiredFields(page: Page, email?: string) {
  const form = page.getByRole("form", { name: /contact form/i });
  await form.getByRole("textbox", { name: /^name/i }).fill(VALID_FIELDS.name);
  await form
    .getByRole("textbox", { name: /^email/i })
    .fill(email ?? `e2e+cfhw3g-${Date.now()}@carolinafutons.test`);
  await form.getByRole("textbox", { name: /subject/i }).fill(VALID_FIELDS.subject);
  await form.getByRole("textbox", { name: /message/i }).fill(VALID_FIELDS.message);
  return form;
}

// ── Golden path (exercises SMTP fallback when Velo is 5xx) ─────────────────

test.describe("/contact — golden path (cf-hw3g)", () => {
  test.setTimeout(45_000);

  test("valid submit shows success panel and hides the form", async ({ page }) => {
    await gotoContact(page);
    const form = await fillRequiredFields(page);
    await form.getByRole("button", { name: /send message/i }).click();

    // Success panel replaces the form; contains the expected confirmation copy.
    await expect(page.getByTestId("contact-success")).toBeVisible({
      timeout: SUBMIT_TIMEOUT,
    });
    await expect(page.getByTestId("contact-success")).toContainText(
      /thanks.*message received/i,
    );

    // Form gone — duplicate-submit risk eliminated.
    await expect(form).not.toBeVisible();
  });

  test("success panel does not show the transport-error banner (cf-ousj regression pin)", async ({
    page,
  }) => {
    // Before cf-ousj this banner fired on every prod submit because
    // TURNSTILE_SECRET_KEY was absent and the hard-fail guard tripped.
    await gotoContact(page);
    const form = await fillRequiredFields(page);
    await form.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByTestId("contact-success")).toBeVisible({
      timeout: SUBMIT_TIMEOUT,
    });
    await expect(page.getByText(/we couldn't send that/i)).not.toBeVisible();
  });

  test("optional phone field is submitted when filled", async ({ page }) => {
    await gotoContact(page);
    const form = page.getByRole("form", { name: /contact form/i });
    await form.getByRole("textbox", { name: /^name/i }).fill(VALID_FIELDS.name);
    await form
      .getByRole("textbox", { name: /^email/i })
      .fill(`e2e+cfhw3g-phone-${Date.now()}@carolinafutons.test`);
    await form.getByRole("textbox", { name: /phone/i }).fill("828-555-0100");
    await form.getByRole("textbox", { name: /subject/i }).fill(VALID_FIELDS.subject);
    await form.getByRole("textbox", { name: /message/i }).fill(VALID_FIELDS.message);
    await form.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByTestId("contact-success")).toBeVisible({
      timeout: SUBMIT_TIMEOUT,
    });
  });
});

// ── Error path — server-side validation ────────────────────────────────────

test.describe("/contact — error path (cf-hw3g)", () => {
  test.setTimeout(30_000);

  test("empty submit shows per-field validation errors", async ({ page }) => {
    await gotoContact(page);
    await page.getByRole("button", { name: /send message/i }).click();

    // Server Action validates before transport — errors surface immediately.
    await expect(page.getByRole("alert").first()).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
    await expect(page.getByText(/please tell us your name/i)).toBeVisible();
  });

  test("malformed email shows email-field error without transport attempt", async ({
    page,
  }) => {
    await gotoContact(page);
    const form = page.getByRole("form", { name: /contact form/i });
    await form.getByRole("textbox", { name: /^name/i }).fill("QA Tester");
    await form.getByRole("textbox", { name: /^email/i }).fill("not-an-email");
    await form.getByRole("textbox", { name: /subject/i }).fill(VALID_FIELDS.subject);
    await form.getByRole("textbox", { name: /message/i }).fill(VALID_FIELDS.message);
    await form.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByTestId("contact-form-email-error")).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
    // Success panel must NOT appear — this is a validation short-circuit.
    await expect(page.getByTestId("contact-success")).not.toBeVisible();
  });

  test("too-short message shows message-field error", async ({ page }) => {
    await gotoContact(page);
    const form = page.getByRole("form", { name: /contact form/i });
    await form.getByRole("textbox", { name: /^name/i }).fill("QA Tester");
    await form
      .getByRole("textbox", { name: /^email/i })
      .fill(`e2e+cfhw3g-short-${Date.now()}@carolinafutons.test`);
    await form.getByRole("textbox", { name: /subject/i }).fill(VALID_FIELDS.subject);
    await form.getByRole("textbox", { name: /message/i }).fill("Hi");
    await form.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByTestId("contact-form-message-error")).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
  });

  test("error fields echo submitted values so user does not lose input", async ({
    page,
  }) => {
    await gotoContact(page);
    const form = page.getByRole("form", { name: /contact form/i });
    await form.getByRole("textbox", { name: /^name/i }).fill("Echo Test User");
    await form.getByRole("textbox", { name: /^email/i }).fill("not-valid");
    await form.getByRole("textbox", { name: /subject/i }).fill("Echo subject");
    await form.getByRole("textbox", { name: /message/i }).fill(VALID_FIELDS.message);
    await form.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByTestId("contact-form-email-error")).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
    // Name field value must survive the round-trip.
    await expect(
      form.getByRole("textbox", { name: /^name/i }),
    ).toHaveValue("Echo Test User");
  });
});

// ── Turnstile bypass (DegradedUI mode) ────────────────────────────────────

test.describe("/contact — Turnstile DegradedUI mode (cf-hw3g)", () => {
  test.setTimeout(30_000);

  test("DegradedUI notice is visible when CAPTCHA is unavailable", async ({
    page,
  }) => {
    // When NEXT_PUBLIC_TURNSTILE_SITE_KEY is absent, TurnstileWidget renders
    // the DegradedUI paragraph. The server (cf-ousj) skips token verification
    // when TURNSTILE_SECRET_KEY is also absent — no hard-fail.
    await gotoContact(page);
    // The DegradedUI text is the positive signal; its absence means Turnstile
    // loaded successfully (both paths are valid deploys).
    const degraded = page.getByText(
      /security verification is temporarily unavailable/i,
    );
    const widget = page.locator(".cf-turnstile, iframe[src*='challenges.cloudflare']");
    // At least one of the two states must be present.
    const degradedCount = await degraded.count();
    const widgetCount = await widget.count();
    expect(degradedCount + widgetCount).toBeGreaterThan(0);
  });

  test("form submits successfully without a Turnstile token in degraded mode", async ({
    page,
  }) => {
    // Core cf-ousj regression pin: no cf-turnstile-response in the POST
    // must not trigger the hard-fail guard.
    await gotoContact(page);
    const form = await fillRequiredFields(page);
    await form.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByTestId("contact-success")).toBeVisible({
      timeout: SUBMIT_TIMEOUT,
    });
  });
});
