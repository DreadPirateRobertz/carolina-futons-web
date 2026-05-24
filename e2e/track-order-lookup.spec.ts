/**
 * cf-ac5d — fixture-OFF E2E tests for /_functions/lookupOrder.
 *
 * Hits the real Velo backend directly, bypassing cfw's Server Component.
 * Asserts that the endpoint is reachable and returns the expected envelope
 * shape — not just HTTP 200 wrapping a { success: false } error body, which
 * is what happens when the function is deployed but wixData throws WDE0027
 * (permission denied) without suppressAuth.
 *
 * ## Running
 *
 * Skipped unless WIX_VELO_STAGING_URL is set:
 *   WIX_VELO_STAGING_URL=https://chrisdealglass.wixstudio.com/my-site \
 *   npx playwright test e2e/track-order-lookup.spec.ts
 *
 * ## What this verifies
 *
 * - Invalid (order#, email) pair → HTTP 200 + { success: false } from the
 *   business-logic layer — NOT a 500 from a permission crash.
 * - Missing args → HTTP 400 with error payload (validator guard).
 * - Invalid JSON body → HTTP 400.
 *
 * What this does NOT assert:
 * - A real order round-trip (requires a live Stores/Orders row + matching
 *   email — tested manually by Stilgar against prod after suppressAuth ships).
 */

import { test, expect, type APIRequestContext } from "@playwright/test";

const STAGING_VELO_BASE = process.env.WIX_VELO_STAGING_URL ?? "";
const STAGING_AVAILABLE = STAGING_VELO_BASE.length > 0;

const stagingTest = STAGING_AVAILABLE ? test : test.skip;

const url = (fn: string): string => `${STAGING_VELO_BASE}/_functions/${fn}`;

const post = (request: APIRequestContext, fn: string, body: unknown) =>
  request.post(url(fn), {
    headers: { "content-type": "application/json" },
    data: body as Record<string, unknown>,
  });

// ── /_functions/lookupOrder ───────────────────────────────────────────────────
// cf-ac5d: before the suppressAuth fix, this endpoint returned HTTP 500 for
// all requests because wixData.query('Stores/Orders').find() (admin-only
// collection) threw WDE0027 inside the webMethod, which propagated past the
// user-level try/catch and landed in post_lookupOrder's serverError branch.

test.describe("/_functions/lookupOrder (cf-ac5d suppressAuth)", () => {
  stagingTest(
    "unknown (order#, email) pair → HTTP 200 + { success: false } business error, NOT 500",
    async ({ request }) => {
      const res = await post(request, "lookupOrder", {
        args: ["99999", "qa-test+ac5d@carolinafutons.test"],
      });
      // Any status other than 200 means the webMethod crashed — before the
      // suppressAuth fix this was 500 (serverError branch in post_lookupOrder).
      expect(res.status()).toBe(200);
      const body = (await res.json()) as { success: boolean; error?: string };
      expect(body.success).toBe(false);
      expect(typeof body.error).toBe("string");
      expect(body.error!.length).toBeGreaterThan(0);
    },
  );

  stagingTest(
    "missing orderNumber → HTTP 400 from the guard before webMethod call",
    async ({ request }) => {
      const res = await post(request, "lookupOrder", {
        args: ["", "qa-test+ac5d@carolinafutons.test"],
      });
      expect(res.status()).toBe(400);
      const body = (await res.json()) as { success: boolean; error: string };
      expect(body.success).toBe(false);
    },
  );

  stagingTest(
    "missing email → HTTP 400",
    async ({ request }) => {
      const res = await post(request, "lookupOrder", {
        args: ["99999", ""],
      });
      expect(res.status()).toBe(400);
      const body = (await res.json()) as { success: boolean };
      expect(body.success).toBe(false);
    },
  );

  stagingTest("invalid JSON → HTTP 400 with error=invalid_json", async ({ request }) => {
    const res = await request.post(url("lookupOrder"), {
      headers: { "content-type": "application/json" },
      data: "not-json",
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("invalid_json");
  });

  stagingTest("OPTIONS preflight → HTTP 200 (CORS)", async ({ request }) => {
    const res = await request.fetch(url("lookupOrder"), {
      method: "OPTIONS",
      headers: {
        origin: STAGING_VELO_BASE,
        "access-control-request-method": "POST",
      },
    });
    expect(res.status()).toBe(200);
  });
});
