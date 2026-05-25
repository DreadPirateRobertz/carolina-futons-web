/**
 * cfw-62f: Auth API smoke tests — regression guard for the cfw-hb3 502 issue.
 *
 * These are API-level tests (request fixture, no browser UI) that verify the
 * /api/auth/register and /api/auth/login routes connect to the Wix SDK and
 * return valid HTTP status codes on the deployed Vercel runtime.
 *
 * The key invariant: neither endpoint may return 502. A 502 indicates the Wix
 * SDK threw unexpectedly (cold-start timeout, env var encoding drift, etc.) —
 * the failure mode cfw-hb3 diagnosed. A 401/409/200 means the SDK connected
 * to Wix and got a meaningful response.
 *
 * Run against Vercel preview:
 *   BASE_URL=https://carolina-futons-web.vercel.app npx playwright test e2e/auth-smoke.spec.ts
 */

import { test, expect } from "@playwright/test";

// cfw-38ij: this whole spec is a Vercel-preview smoke matrix — it asserts
// connected-backend contracts (401 / 409 / 200) that require a working
// Wix SDK + real Wix tenant. In fixture-mode CI (no WIX_VELO_SITE_URL,
// no real tenant), the auth routes return 500 because the SDK fails to
// initialize, which is correct behavior for that environment but breaks
// the contract assertions. Skip in fixture mode; run unconditionally
// against any BASE_URL that has the env vars wired.
const isFixtureMode = process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1";

// Fixed reserved-for-smoke-testing account — already registered in Wix so
// /api/auth/register reliably returns 409 (emailAlreadyExists) without
// creating throwaway accounts on every run.
const SMOKE_EMAIL = "halworker85+cfw-hb3@gmail.com";
const SMOKE_WRONG_PASSWORD = "definitely-wrong-password-12345";

test.describe("/api/auth/register — smoke (cfw-62f)", () => {
  test.skip(
    isFixtureMode,
    "cfw-38ij: smoke matrix needs a connected Wix SDK — run against BASE_URL=https://carolina-futons-web.vercel.app",
  );

  test("returns 200 or 409 — not 502 (Wix SDK connected)", async ({
    request,
  }) => {
    const res = await request.post("/api/auth/register", {
      data: { email: SMOKE_EMAIL, password: SMOKE_WRONG_PASSWORD },
    });
    expect(res.status()).not.toBe(502);
    expect([200, 409, 422]).toContain(res.status());
  });

  test("409 body contains a user-facing error string (no raw SDK leak)", async ({
    request,
  }) => {
    const res = await request.post("/api/auth/register", {
      data: { email: SMOKE_EMAIL, password: SMOKE_WRONG_PASSWORD },
    });
    if (res.status() === 409) {
      const body = (await res.json()) as { error?: string };
      expect(typeof body.error).toBe("string");
      expect(body.error!.length).toBeGreaterThan(0);
    } else {
      // 200 or 422 — both valid non-502 outcomes
      expect([200, 422]).toContain(res.status());
    }
  });
});

test.describe("/api/auth/login — smoke (cfw-62f)", () => {
  test.skip(
    isFixtureMode,
    "cfw-38ij: smoke matrix needs a connected Wix SDK — run against BASE_URL=https://carolina-futons-web.vercel.app",
  );

  test("wrong credentials return 401 — not 502 (Wix SDK connected)", async ({
    request,
  }) => {
    const res = await request.post("/api/auth/login", {
      data: { email: SMOKE_EMAIL, password: SMOKE_WRONG_PASSWORD },
    });
    expect(res.status()).not.toBe(502);
    expect(res.status()).toBe(401);
  });

  test("401 body contains a user-facing error string", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      data: { email: SMOKE_EMAIL, password: SMOKE_WRONG_PASSWORD },
    });
    const body = (await res.json()) as { error?: string };
    expect(typeof body.error).toBe("string");
    expect(body.error!.length).toBeGreaterThan(0);
  });

  test("missing body returns 400 — not 502", async ({ request }) => {
    const res = await request.post("/api/auth/login", {
      data: {},
    });
    expect(res.status()).not.toBe(502);
    expect(res.status()).toBe(400);
  });
});

// cfw-fpnu: regression guard against the unverified-account 502.
// Pre-fix: Wix's client.auth.login THREW for unverified accounts
// (enumeration prevention via SDK-internal re-throw), the cfw login route
// fell through to failWith502 → 502 + Sentry noise + revenue leak. Post-fix
// the throw classifies and maps onto the documented EMAIL_VERIFICATION_REQUIRED
// shape so SignUpForm / AccountSignIn route to the verify-email screen.
//
// Skip-gated like the rest of the smoke matrix: needs an env var pointing
// at an account that signed up but never verified its email. Provision via
// a disposable inbox + don't click the verify link. Same operational shape
// as TEST_MEMBER_PASSWORD — see crew/blaidd/qa-tour-account-flow-live-2026-05-22.md
// §"untestable this session" for the rationale.
const UNVERIFIED_EMAIL = process.env.TEST_UNVERIFIED_EMAIL;
const UNVERIFIED_PASSWORD = process.env.TEST_UNVERIFIED_PASSWORD;

test.describe("cfw-fpnu — unverified-account login returns email_verification_required, not 502", () => {
  test.skip(
    !UNVERIFIED_EMAIL || !UNVERIFIED_PASSWORD,
    "Needs TEST_UNVERIFIED_EMAIL + TEST_UNVERIFIED_PASSWORD env vars (a registered-but-unverified Wix account).",
  );

  test("unverified login returns 200 + state=email_verification_required (no 502)", async ({
    request,
  }) => {
    const res = await request.post("/api/auth/login", {
      data: { email: UNVERIFIED_EMAIL!, password: UNVERIFIED_PASSWORD! },
    });
    expect(
      res.status(),
      "cfw-fpnu regression: unverified login MUST NOT 502 — that's the revenue/UX leak we fixed",
    ).not.toBe(502);
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { state?: string; error?: string };
    expect(body.state).toBe("email_verification_required");
    expect(body.error).toBeUndefined();
  });
});
