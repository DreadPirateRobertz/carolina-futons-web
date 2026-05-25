/**
 * cf-faqu: /swatch-request E2E — verify cf-tusv suppressAuth fix.
 *
 * cf-tusv added suppressAuth: true to all wixData calls in swatchRequest.web.js.
 * Without it, anonymous /_functions/sampleRequests calls threw WDE0027 (permission
 * denied) and the frontend saw HTTP 500. After the fix the endpoint returns proper
 * { success: true/false } responses and the Next.js server action correctly
 * surfaces them (cf-b65n body.success check).
 *
 * Two test suites:
 *   1. API contract (WIX_VELO_STAGING_URL gated) — hit Velo directly, verify
 *      input-validation paths return 200 + { success: false }, not 500.
 *   2. UI — golden path (success banner), empty-submit (field alerts), and
 *      swatch-skipped (swatch alert) to confirm errors surface, not silent-fail.
 */

import { test, expect, type Page, type APIRequestContext } from "@playwright/test";

const PAGE_TIMEOUT = 20_000;

// ── Staging-gated API helpers ─────────────────────────────────────────────────

const STAGING_VELO_BASE = process.env.WIX_VELO_STAGING_URL ?? "";
const STAGING_AVAILABLE = STAGING_VELO_BASE.length > 0;
const stagingTest = STAGING_AVAILABLE ? test : test.skip;

const veloUrl = (fn: string): string => `${STAGING_VELO_BASE}/_functions/${fn}`;

const postVelo = (request: APIRequestContext, fn: string, body: unknown) =>
  request.post(veloUrl(fn), {
    headers: { "content-type": "application/json" },
    data: body as Record<string, unknown>,
  });

// ── UI helper ─────────────────────────────────────────────────────────────────

async function gotoSwatchRequest(page: Page) {
  await page.goto("/swatch-request", { timeout: PAGE_TIMEOUT });
  await page.getByRole("button", { name: /request swatches/i }).waitFor({
    state: "visible",
    timeout: PAGE_TIMEOUT,
  });
}

// ── API contract (cf-faqu / cf-tusv suppressAuth verification) ─────────────────
// Hits /_functions/sampleRequests directly, bypassing the Next.js server action.
// Before cf-tusv: any request reaching wixData threw WDE0027 → HTTP 500.
// After cf-tusv: wixData calls succeed; validation errors return 200 + {success:false}.

test.describe("/_functions/sampleRequests — API contract (cf-faqu)", () => {
  stagingTest(
    "empty swatchIds → 200 + { success: false } (not 500 / WDE0027)",
    async ({ request }) => {
      const res = await postVelo(request, "sampleRequests", {
        swatchIds: [],
        contactInfo: {
          firstName: "QA",
          lastName: "Tester",
          email: "qa-test+cfaqu-empty@carolinafutons.test",
          address1: "123 Test St",
          city: "Asheville",
          state: "NC",
          zip: "28801",
        },
      });
      expect(res.status()).toBe(200);
      const body = (await res.json()) as { success: boolean; error?: string };
      expect(body.success).toBe(false);
      expect(typeof body.error).toBe("string");
      expect(body.error).toMatch(/swatch/i);
    },
  );

  stagingTest(
    "null contactInfo → 200 + { success: false } (not 500 / WDE0027)",
    async ({ request }) => {
      const res = await postVelo(request, "sampleRequests", {
        swatchIds: ["fake-swatch-id"],
        contactInfo: null,
      });
      expect(res.status()).toBe(200);
      const body = (await res.json()) as { success: boolean; error?: string };
      expect(body.success).toBe(false);
      expect(typeof body.error).toBe("string");
    },
  );

  stagingTest(
    "invalid email in contactInfo → 200 + { success: false } (not 500)",
    async ({ request }) => {
      const res = await postVelo(request, "sampleRequests", {
        swatchIds: ["fake-swatch-id"],
        contactInfo: {
          firstName: "QA",
          lastName: "Tester",
          email: "not-an-email",
          address1: "123 Test St",
          city: "Asheville",
          state: "NC",
          zip: "28801",
        },
      });
      expect(res.status()).toBe(200);
      const body = (await res.json()) as { success: boolean; error?: string };
      expect(body.success).toBe(false);
      expect(body.error).toMatch(/email/i);
    },
  );

  stagingTest("invalid JSON body → 400", async ({ request }) => {
    const res = await request.post(veloUrl("sampleRequests"), {
      headers: { "content-type": "application/json" },
      data: "not-json",
    });
    expect(res.status()).toBe(400);
  });

  stagingTest(
    "smoke: endpoint reachable — not 404 (cf-tusv PR #1579 must be published)",
    async ({ request }) => {
      const res = await postVelo(request, "sampleRequests", { swatchIds: [] });
      expect(
        res.status(),
        "404 means cfutons backend not published to staging — cf-tusv PR #1579 must be live on the staging Wix Studio site",
      ).not.toBe(404);
      expect(res.status()).toBeLessThan(500);
    },
  );
});

// ── UI tests ──────────────────────────────────────────────────────────────────

test.describe("/swatch-request — UI (cf-faqu)", () => {
  test.setTimeout(45_000);

  test("page returns HTTP 200 and renders the submit button", async ({ page }) => {
    const res = await page.goto("/swatch-request", { timeout: PAGE_TIMEOUT });
    expect(res?.status()).toBe(200);
    await expect(
      page.getByRole("button", { name: /request swatches/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
  });

  test("valid submit → success banner visible, no transport error banner, form gone", async ({
    page,
  }) => {
    await gotoSwatchRequest(page);

    // Select the first available swatch. If this times out, WIX_VELO_SITE_URL
    // may not be configured or FabricSwatches CMS is empty on this deploy.
    const swatchCheckbox = page.locator('input[name="swatchIds"]').first();
    await swatchCheckbox.waitFor({ state: "visible", timeout: PAGE_TIMEOUT });
    await swatchCheckbox.check();

    await page.locator('input[name="firstName"]').fill("QA");
    await page.locator('input[name="lastName"]').fill("Tester");
    await page
      .locator('input[name="email"]')
      .fill(`e2e+cfaqu-${Date.now()}@carolinafutons.test`);
    await page.locator('input[name="address1"]').fill("123 Swatch Lane");
    await page.locator('input[name="city"]').fill("Asheville");
    await page.locator('select[name="state"]').selectOption("NC");
    await page.locator('input[name="zip"]').fill("28801");

    await page.getByRole("button", { name: /request swatches/i }).click();

    await expect(page.getByTestId("swatch-request-success")).toBeVisible({
      timeout: PAGE_TIMEOUT,
    });
    await expect(page.getByTestId("swatch-request-success")).toContainText(
      /request received/i,
    );
    // Transport-error banner must not appear alongside the success panel.
    await expect(
      page.locator('[role="alert"][aria-live="assertive"]'),
    ).not.toBeVisible();
    // Form must be replaced by the success panel — no double-submit risk.
    await expect(page.locator('input[name="firstName"]')).not.toBeVisible();
  });

  test("empty submit shows inline field validation alerts", async ({ page }) => {
    await gotoSwatchRequest(page);

    await page.getByRole("button", { name: /request swatches/i }).click();

    // At least one role="alert" for a required field must be visible.
    const firstAlert = page.locator('[role="alert"]').first();
    await expect(firstAlert).toBeVisible({ timeout: PAGE_TIMEOUT });
    // Success panel must not appear.
    await expect(page.getByTestId("swatch-request-success")).not.toBeVisible();
  });

  test("contact filled but no swatch selected → swatch validation alert visible", async ({
    page,
  }) => {
    await gotoSwatchRequest(page);

    // Fill all required contact fields — intentionally skip swatch selection.
    await page.locator('input[name="firstName"]').fill("QA");
    await page.locator('input[name="lastName"]').fill("Tester");
    await page
      .locator('input[name="email"]')
      .fill(`e2e+cfaqu-noswatches-${Date.now()}@carolinafutons.test`);
    await page.locator('input[name="address1"]').fill("123 Swatch Lane");
    await page.locator('input[name="city"]').fill("Asheville");
    await page.locator('select[name="state"]').selectOption("NC");
    await page.locator('input[name="zip"]').fill("28801");

    await page.getByRole("button", { name: /request swatches/i }).click();

    // "At least one swatch must be selected." — rendered by the swatch fieldset.
    await expect(
      page.locator('[role="alert"]').filter({ hasText: /swatch/i }),
    ).toBeVisible({ timeout: PAGE_TIMEOUT });
    await expect(page.getByTestId("swatch-request-success")).not.toBeVisible();
  });
});
