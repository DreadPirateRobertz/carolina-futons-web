/**
 * Transactional email HTTP round-trip verification — cf-nujp
 *
 * Verifies that all transactional email trigger routes accept the correct
 * payload and return the expected HTTP status. No real emails are sent:
 *   • In fixture/dev mode (WIX_VELO_SITE_URL unset) routes short-circuit
 *     after validation and return 200.
 *   • Validation failures always return 400 regardless of mode.
 *
 * Routes under test:
 *   POST /api/email/trigger   — welcome + cart-recovery triggers
 *   POST /api/auth/register   — welcome email fires on successful registration
 *   POST /api/notify-me       — back-in-stock notification sign-up
 *   POST /api/swatch-request  — fabric swatch sample request
 */

import { test, expect } from "@playwright/test";

// ── /api/email/trigger ────────────────────────────────────────────────────────

test.describe("/api/email/trigger — email dispatch gateway", () => {
  test("cart-recovery trigger with valid items returns 200 ok", async ({
    request,
  }) => {
    const res = await request.post("/api/email/trigger", {
      data: {
        type: "cart-recovery",
        items: [{ productId: "prod-123", quantity: 1 }],
      },
    });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { ok: boolean; skipped?: string };
    expect(body.ok).toBe(true);
    // Item 7 (cf-q5cy): fixture-mode sentinel — if CI mis-configures Velo credentials
    // and the route actually calls Velo instead of short-circuiting, this fails fast.
    expect(body.skipped).toBe("fixture-mode");
  });

  test("welcome trigger with valid email returns 200 ok", async ({
    request,
  }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "welcome", email: "test@example.com" },
    });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  test("unknown type returns 400", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "unknown-type" },
    });
    expect(res.status()).toBe(400);
  });

  test("cart-recovery with empty items returns 400", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "cart-recovery", items: [] },
    });
    expect(res.status()).toBe(400);
  });

  test("welcome without email returns 400", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "welcome" },
    });
    expect(res.status()).toBe(400);
  });

  test("non-object JSON body returns 400 invalid-body (cf-w1u1)", async ({ request }) => {
    // Playwright JSON-encodes string data → "not-json" arrives as a valid JSON string.
    // req.json() succeeds; the typeof-object guard fires → "invalid body".
    const res = await request.post("/api/email/trigger", {
      data: "not-json",
      headers: { "content-type": "application/json" },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/invalid body/i);
  });

  test("null JSON body returns 400 with invalid-body error (cf-w1u1 + cf-q5cy)", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: "null",
      headers: { "content-type": "application/json" },
    });
    expect(res.status()).toBe(400);
    // Item 6 (cf-q5cy): assert error message so a refactor that hits a different
    // 400 branch can't silently pass this test.
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/invalid body/i);
  });

  // Item 3 (cf-q5cy): JSON primitive bodies pass JSON.parse but fail the
  // typeof-object guard — each must return 400 { error: /invalid body/ }.
  test("JSON number body returns 400 invalid-body", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: "42",
      headers: { "content-type": "application/json" },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/invalid body/i);
  });

  test("JSON string body returns 400 invalid-body", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: '"hello"',
      headers: { "content-type": "application/json" },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/invalid body/i);
  });

  test("JSON boolean body returns 400 invalid-body", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: "true",
      headers: { "content-type": "application/json" },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/invalid body/i);
  });

  // Item 4 (cf-q5cy): JSON array body passes typeof-object + non-null guards,
  // then falls through to type validation → unknown-type 400.
  test("JSON array body returns 400 (falls through to unknown-type validation)", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: "[]",
      headers: { "content-type": "application/json" },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/welcome.*cart-recovery|cart-recovery.*welcome/i);
  });

  // Item 1 (cf-q5cy): non-string email values — route.ts:33 typeof guard.
  test("welcome trigger with numeric email returns 400", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "welcome", email: 123 },
    });
    expect(res.status()).toBe(400);
  });

  test("welcome trigger with null email returns 400", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "welcome", email: null },
    });
    expect(res.status()).toBe(400);
  });

  test("welcome trigger with array email returns 400", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "welcome", email: [] },
    });
    expect(res.status()).toBe(400);
  });

  // Item 2 (cf-q5cy): non-array items values — route.ts:36 Array.isArray guard.
  test("cart-recovery with string items returns 400", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "cart-recovery", items: "string" },
    });
    expect(res.status()).toBe(400);
  });

  test("cart-recovery with object items returns 400", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "cart-recovery", items: { productId: "x" } },
    });
    expect(res.status()).toBe(400);
  });

  test("cart-recovery with null items returns 400", async ({ request }) => {
    const res = await request.post("/api/email/trigger", {
      data: { type: "cart-recovery", items: null },
    });
    expect(res.status()).toBe(400);
  });

  // Item 5 (cf-q5cy): Velo RPC failure path — route.ts:51-59.
  // Contract: POST returns HTTP 200 { ok: false, error: 'trigger-failed' } when callVelo throws.
  // Design intent: email triggers must not block the primary user flow.
  // Untestable from Playwright E2E (callVelo is module-internal; no injection point).
  // Cover with a unit test in __tests__/email-trigger.test.ts instead.
  test.skip("Velo RPC failure returns HTTP 200 with ok:false (route.ts:58)", async () => {
    // If you reach this: wire up a test double for callVelo in a unit test file.
    // Expected response: { ok: false, error: 'trigger-failed' }, status 200.
  });
});

// ── /api/auth/register — welcome email fires on sign-up ───────────────────────

test.describe("/api/auth/register — welcome email on registration", () => {
  // cfw-38ij: middleware.ts rate-limits /api/auth/register to 5 attempts
  // per 5min per client IP. The earlier tests in this file exhaust the
  // localhost (127.0.0.1) window so these two get 429 instead of 400.
  // Pass distinct x-forwarded-for headers so each test rate-limits on
  // its own bucket. getClientIpKey() prefers x-forwarded-for over the
  // socket IP. Test-only header isolation; no product-code change.
  test("register with missing email returns 400 (no welcome email queued)", async ({
    request,
  }) => {
    const res = await request.post("/api/auth/register", {
      data: { password: "password123" },
      headers: { "x-forwarded-for": "10.0.0.97" },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/required/i);
  });

  test("register with missing password returns 400", async ({ request }) => {
    const res = await request.post("/api/auth/register", {
      data: { email: "new@example.com" },
      headers: { "x-forwarded-for": "10.0.0.98" },
    });
    expect(res.status()).toBe(400);
  });

  test("register with valid payload reaches Wix (not a 5xx framework error)", async ({
    request,
  }) => {
    // cfw-38ij: this test asserts our handler returns a non-500 status
    // (either 502 Wix-unreachable or 200 with a Wix error state) — proving
    // we never throw 500 from our own code. In fixture-mode CI without
    // WIX_VELO_SITE_URL, the SDK init fails and the route DOES return 500
    // (a legitimate environment outcome, not the handler bug this test
    // pins). Skip in fixture mode; run unconditionally against any
    // BASE_URL with Wix env vars wired.
    test.skip(
      process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1",
      "Wix SDK init requires WIX_VELO_SITE_URL — run against BASE_URL=https://carolina-futons-web.vercel.app",
    );
    const res = await request.post("/api/auth/register", {
      data: { email: "cf-nujp-ci@example.com", password: "Ci!test9876" },
    });
    expect(res.status()).not.toBe(500);
    expect(res.headers()["content-type"]).toContain("application/json");
  });
});

// ── /api/notify-me ────────────────────────────────────────────────────────────

test.describe("/api/notify-me — back-in-stock notification sign-up", () => {
  test("valid email + productId returns 200", async ({ request }) => {
    const res = await request.post("/api/notify-me", {
      data: { email: "waiting@example.com", productId: "prod-abc-123" },
    });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  test("invalid email returns 400", async ({ request }) => {
    const res = await request.post("/api/notify-me", {
      data: { email: "not-an-email", productId: "prod-abc-123" },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/email/i);
  });

  test("missing productId returns 400", async ({ request }) => {
    const res = await request.post("/api/notify-me", {
      data: { email: "waiting@example.com" },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/productId/i);
  });

  test("empty body returns 400", async ({ request }) => {
    const res = await request.post("/api/notify-me", { data: {} });
    expect(res.status()).toBe(400);
  });
});

// ── /api/swatch-request ───────────────────────────────────────────────────────

const VALID_CONTACT = {
  firstName: "Jane",
  lastName: "Doe",
  email: "jane@example.com",
  address1: "123 Main St",
  city: "Raleigh",
  state: "NC",
  zip: "27601",
};

test.describe("/api/swatch-request — fabric swatch sample request", () => {
  test("valid swatchIds + contactInfo returns 200", async ({ request }) => {
    const res = await request.post("/api/swatch-request", {
      data: {
        swatchIds: ["swatch-1"],
        contactInfo: VALID_CONTACT,
      },
    });
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  test("empty swatchIds array returns 400", async ({ request }) => {
    const res = await request.post("/api/swatch-request", {
      data: { swatchIds: [], contactInfo: VALID_CONTACT },
    });
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/swatch/i);
  });

  test("more than 5 swatchIds returns 400", async ({ request }) => {
    const res = await request.post("/api/swatch-request", {
      data: {
        swatchIds: ["a", "b", "c", "d", "e", "f"],
        contactInfo: VALID_CONTACT,
      },
    });
    expect(res.status()).toBe(400);
  });

  test("missing contactInfo email returns 400", async ({ request }) => {
    const res = await request.post("/api/swatch-request", {
      data: {
        swatchIds: ["swatch-1"],
        contactInfo: { ...VALID_CONTACT, email: "" },
      },
    });
    expect(res.status()).toBe(400);
  });

  test("invalid ZIP code returns 400", async ({ request }) => {
    const res = await request.post("/api/swatch-request", {
      data: {
        swatchIds: ["swatch-1"],
        contactInfo: { ...VALID_CONTACT, zip: "not-a-zip" },
      },
    });
    expect(res.status()).toBe(400);
  });
});
