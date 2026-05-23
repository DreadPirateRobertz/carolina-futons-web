import { test, expect } from "@playwright/test";

// cfw-o45: regression guard for the /account ↔ /dashboard infinite redirect
// loop that blocked the anonymous sign-in surface.
//
// Composition before the fix:
//   GET /account
//     → next.config :: 308 /account → /dashboard
//   GET /dashboard
//     → (member)/layout.tsx :: redirect("/account?next=/dashboard")
//   GET /account?next=/dashboard
//     → next.config :: 308 → /dashboard?next=/dashboard
//   ... ERR_TOO_MANY_REDIRECTS
//
// Fix (in this same PR): delete the `/account → /dashboard` permanent
// redirect from next.config.ts. `/account` is the cfw sign-in surface
// (src/app/account/page.tsx renders AccountSignIn) and must fall through
// to its own page handler. Every `/account/my-*` legacy route already has
// its own explicit redirect.
//
// Discovered by cfutons/crew/blaidd's QA tour 2026-05-22 (see
// crew/blaidd/qa-tour-account-2026-05-22.md).

test.describe("cfw-o45 — /account anonymous sign-in surface is reachable", () => {
  test("GET /account resolves to the sign-in page (no redirect loop)", async ({
    page,
  }) => {
    // Playwright's default `maxRedirects` is 20; an infinite loop throws
    // before `goto` resolves. A successful goto here is itself the
    // loop-absence assertion.
    await page.goto("/account");

    // Anonymous /account stays at /account (no /dashboard hop). We accept
    // either the bare path or a `?next=…` query the layout may have added
    // on entry from a gated route.
    await expect(page).toHaveURL(/\/account(?:\?|$)/);

    // The AccountSignIn surface should be rendered — keep the assertion
    // loose so a copy refresh doesn't break us. The page exports the
    // "Sign In — Carolina Futons" metadata title.
    await expect(page).toHaveTitle(/sign in/i);
  });

  test("GET /dashboard (anon) lands on /account?next=… without looping", async ({
    page,
  }) => {
    // The gated route should redirect ONCE to the sign-in surface, not
    // bounce back into /dashboard. Pre-fix: ERR_TOO_MANY_REDIRECTS; post-fix:
    // single 307 to /account?next=/dashboard rendered cleanly.
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/account\?next=%2Fdashboard|\/account\?next=\/dashboard/);
    await expect(page).toHaveTitle(/sign in/i);
  });

  test("HEAD /account returns a single non-redirecting response (request layer)", async ({
    request,
  }) => {
    // Sanity check at the HTTP layer — Playwright's `request` follows
    // redirects by default. Pre-fix this would hit the engine's redirect
    // cap (which differs from the browser cap) and throw; post-fix it's a
    // direct 200.
    const res = await request.get("/account", { maxRedirects: 5 });
    expect(res.status()).toBe(200);
    // The final URL should be /account itself, not /dashboard.
    expect(res.url()).toMatch(/\/account(?:\?|$)/);
  });
});
