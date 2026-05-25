/**
 * Convoy: Mac-side failing-test spec for 3 auth-UX beads (godfrey 2026-05-22).
 * Single file pins acceptance for all 3 — opal lands the impl in one Linux PR.
 *
 * - cfw-2qp P2 — /account?reset=sent has no banner UI.
 *     Fix: AccountSignIn reads `?reset=sent` query and renders a "we've
 *     emailed you the reset link" banner above the form.
 *
 * - cfw-75e P2 — welcome email never fires on `email_verification_required`.
 *     SignUpForm.tsx:48-53 early-returns before the welcome-trigger POST;
 *     most prod registrations hit the verification branch, so welcome never
 *     ships.
 *     Fix: fire `POST /api/email/trigger { type: "welcome", email }` BEFORE
 *     the early return on the verification branch. (Per cfw-75e bead "Fix
 *     option 3" — fastest path, consensus with godfrey/rennala that double-
 *     send concern is moot because Wix's verification email and CF's
 *     welcome email are different surfaces.)
 *
 * - cfw-epn P4 — verifyPending "Back to sign in/up" doesn't clear form state.
 *     SignUpForm.tsx:100 + AccountSignIn.tsx:84 onClick={() => setVerifyPending(false)}
 *     leaves email/password/confirm fields populated. One re-click submits
 *     the same payload again.
 *     Fix: onClick handler also clears the relevant useState fields.
 *
 * Pattern: same as cf-rqpb / cf-csxt — godfrey drafts spec + posts as
 * helper artifact; opal folds impl into one PR.
 *
 * Run with:
 *   npx playwright test e2e/convoy-auth-ux-2026-05-22.spec.ts
 *
 * Pre-fix expectation:
 *   - cfw-2qp test RED  (no banner element exists today)
 *   - cfw-75e test RED  (no /api/email/trigger POST fires on verify branch)
 *   - cfw-epn × 2 RED  (form fields retained after Back click)
 *
 * Post-fix expectation: all 4 GREEN.
 */

import { test, expect } from "@playwright/test";

// All tests mock /api/auth/* so the spec is offline-deterministic and
// doesn't depend on a Wix tenant being reachable from CI.

test.describe("cfw-2qp — /account?reset=sent banner UI (forgot-password confirmation)", () => {
  test("renders a visible reset-link-sent banner above the sign-in form", async ({ page }) => {
    await page.goto("/account?reset=sent");
    // Form must still render — banner is ADDITIONAL UI, not a replacement.
    await expect(page.getByLabel(/^email$/i)).toBeVisible();

    // Acceptance: a status banner/alert (role="status" or role="alert")
    // containing the canonical reset-link-sent copy. Implementation may
    // choose role="status" (polite) or role="alert" (assertive) — accept
    // either. Copy regex pinned loosely so opal can phrase it idiomatically
    // ("we've emailed you a reset link", "check your email", "reset link
    // sent", etc.) without breaking the test.
    // Scope to <main> so Next.js's #__next-route-announcer__
    // (role="alert", emitted at the route root for every navigation)
    // doesn't trip strict-mode. Accept either role="status" (polite)
    // or role="alert" (assertive) inside the page's main content.
    const banner = page
      .locator("main")
      .getByRole("status")
      .or(page.locator("main").getByRole("alert"));
    await expect(banner).toContainText(/email|reset|sent|inbox/i);
  });
});

test.describe("cfw-75e — welcome email fires on email_verification_required branch", () => {
  test("POST /api/email/trigger { type: 'welcome' } fires when register returns email_verification_required", async ({
    page,
  }) => {
    // Mock the register endpoint to return the verification-required state.
    await page.route("**/api/auth/register", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ state: "email_verification_required" }),
      });
    });

    // Record any POST to the welcome-trigger endpoint.
    const triggerCalls: Array<Record<string, unknown>> = [];
    await page.route("**/api/email/trigger", async (route) => {
      const req = route.request();
      try {
        const body = req.postDataJSON?.();
        if (body) triggerCalls.push(body);
      } catch {
        /* non-JSON body — record empty object as proof of call */
        triggerCalls.push({});
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      });
    });

    await page.goto("/signup");
    await page.getByLabel(/^email$/i).fill("convoy-welcome@example.com");
    await page.getByLabel(/^password$/i).fill("password123");
    await page.getByLabel(/confirm password/i).fill("password123");
    await page.getByRole("button", { name: /create account/i }).click();

    // Verify the "Check your email" screen renders (proves the verification
    // branch took, so we know the welcome-trigger path is the one being
    // tested — not the auto-verified happy-path branch).
    await expect(
      page.getByRole("heading", { name: /check your email/i }),
    ).toBeVisible();

    // Acceptance: at least one welcome trigger fired with the entered email.
    // expect.poll covers the fire-and-forget `void fetch(...)` pattern —
    // the trigger is dispatched asynchronously after state transitions.
    await expect
      .poll(
        () =>
          triggerCalls.find(
            (c) => c.type === "welcome" && c.email === "convoy-welcome@example.com",
          ) ?? null,
        {
          timeout: 3000,
          message:
            "expected POST /api/email/trigger {type:'welcome', email:'convoy-welcome@example.com'} after email_verification_required register response — got " +
            JSON.stringify(triggerCalls),
        },
      )
      .not.toBeNull();
  });
});

test.describe("cfw-epn — verifyPending 'Back to sign in/up' clears form state", () => {
  test("SignUpForm: Back to sign up clears email + password + confirm fields", async ({
    page,
  }) => {
    await page.route("**/api/auth/register", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ state: "email_verification_required" }),
      });
    });
    // Soak any welcome trigger from cfw-75e fix so this test doesn't
    // depend on cfw-75e's landing order.
    await page.route("**/api/email/trigger", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "{}" }),
    );

    await page.goto("/signup");
    await page.getByLabel(/^email$/i).fill("convoy-back@example.com");
    await page.getByLabel(/^password$/i).fill("password123");
    await page.getByLabel(/confirm password/i).fill("password123");
    await page.getByRole("button", { name: /create account/i }).click();

    // Verify-pending screen.
    await expect(
      page.getByRole("heading", { name: /check your email/i }),
    ).toBeVisible();

    // Back to sign up.
    await page.getByRole("button", { name: /back to sign up/i }).click();

    // Form re-mounts — all 3 fields must be empty.
    await expect(page.getByLabel(/^email$/i)).toHaveValue("");
    await expect(page.getByLabel(/^password$/i)).toHaveValue("");
    await expect(page.getByLabel(/confirm password/i)).toHaveValue("");
  });

  test("AccountSignIn: Back to sign in clears email + password fields", async ({
    page,
  }) => {
    // AccountSignIn reaches verifyPending when /api/auth/login returns
    // email_verification_required (a member who registered but never
    // verified, then tried to sign in).
    await page.route("**/api/auth/login", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ state: "email_verification_required" }),
      });
    });

    await page.goto("/account");
    await page.getByLabel(/^email$/i).fill("convoy-back-signin@example.com");
    await page.getByLabel(/^password$/i).fill("password123");
    await page.getByRole("button", { name: /sign in/i }).click();

    await expect(
      page.getByRole("heading", { name: /check your email/i }),
    ).toBeVisible();

    await page.getByRole("button", { name: /back to sign in/i }).click();

    await expect(page.getByLabel(/^email$/i)).toHaveValue("");
    await expect(page.getByLabel(/^password$/i)).toHaveValue("");
  });
});
