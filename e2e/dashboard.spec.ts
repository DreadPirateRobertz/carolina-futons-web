import { test, expect } from "@playwright/test";

test.describe("/dashboard — member gate (no live Wix creds needed)", () => {
  // cfw-o45 / cf-w5ks: anon gate redirects to the cfw sign-in surface
  // (/account?next=…), NOT the homepage with ?auth_required=1. The
  // unit-level regression guard lives in src/__tests__/MemberLayout.test.tsx.
  test("unauthenticated visitor is redirected to the sign-in page with ?next=…", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/account\?next=%2Fdashboard|\/account\?next=\/dashboard/);
  });

  test("redirect preserves on nested account routes (scaffolded or not)", async ({
    page,
  }) => {
    await page.goto("/dashboard/orders");
    // Gate fires before the child segment resolves — same /account?next=…
    // redirect target. The ?next path may encode either /dashboard (layout
    // gate) or the specific child segment depending on how Next collapses
    // the redirect chain; either is acceptable so long as it points back
    // into /dashboard*.
    await expect(page).toHaveURL(
      /\/account\?next=(%2F|\/)dashboard(%2F|\/)?orders?|\/account\?next=(%2F|\/)dashboard/,
    );
  });
});

// Full login → dashboard round-trip is now covered by e2e/member.spec.ts
// running under the "member" Playwright project (storageState from auth.setup.ts).
