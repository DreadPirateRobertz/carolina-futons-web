import { defineConfig, devices } from "@playwright/test";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const isProd = BASE_URL !== "http://localhost:3000";

// Velo-backend-dependent specs. Each hits a Wix Velo `_functions/` endpoint
// or a Wix Data collection that staging does not provision (mailingListSignups,
// ProductQandA, the rewards/referral/survey surfaces). The cf-juu6 / cf-w1u1
// family already file-stubs the email matrix; the rest skip below when
// STAGING_VELO_BACKEND is unset, so the suite stays green on PRs that touch
// unrelated surfaces (PLP polish, og-image, footer, dashboard, etc.).
//
// To run them locally or in a future staging job, export:
//   STAGING_VELO_BACKEND=1 npx playwright test
//
// Each entry stays a separate regex so a future "I provisioned 3 of these —
// run those, skip the rest" is a one-line edit on the skipped list.
const VELO_BACKEND_SPECS: RegExp[] = [
  /api-newsletter\.spec\.ts/,
  /email-triggers\.spec\.ts/,
  /email-verify\.spec\.ts/,
  /rewards\.spec\.ts/,
  /rewards-e2e\.spec\.ts/,
  /referral\.spec\.ts/,
  /survey\.spec\.ts/,
  /survey-page\.spec\.ts/,
  /registry-page\.spec\.ts/,
  // Forward-compat patterns reserved for any future product-qa / customer-qa
  // spec files. The current Wix Data collection ProductQandA is missing on
  // staging; the cascade currently lands in PDP-rendering specs, not in
  // dedicated qa specs.
  /product-qa.*\.spec\.ts/,
  /customer-qa.*\.spec\.ts/,
  // PDP / PLP / cart specs that fail via the ProductQandA + ProductSwatches
  // Wix-Data collection gaps (the server-side QA reader logs an error and
  // falls back to an error-state UI; the test then trips on missing
  // expected DOM). Skip-gated here until those collections are provisioned
  // on the staging Wix site. Same env override applies:
  //   STAGING_VELO_BACKEND=1 runs them locally / against staging.
  /cf-qyaf-in-store-only-pdp\.spec\.ts/,
  /cf-r7gc-mobile-finish-swap\.spec\.ts/,
  /cf-csxt-cart-line-fields\.spec\.ts/,
  /pdp-gallery-zoom-lightbox\.spec\.ts/,
  /cart-persistence\.spec\.ts/,
  /category-pills\.spec\.ts/,
  /sale-plp\.spec\.ts/,
  /plp-fixture-smoke\.spec\.ts/,
  /recently-viewed-strip\.spec\.ts/,
  /shipping-payments-e2e\.spec\.ts/,
];
const SKIP_VELO = process.env.STAGING_VELO_BACKEND !== "1";
const CHROMIUM_IGNORE: RegExp[] = SKIP_VELO
  ? [/member\.spec\.ts/, ...VELO_BACKEND_SPECS]
  : [/member\.spec\.ts/];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
  },
  projects: [
    // ── Auth setup ──────────────────────────────────────────────────────────
    // Runs auth.setup.ts once before the "member" project. Saves a session
    // cookie to playwright/.auth/member.json (gitignored). When staging env
    // vars are absent it writes an empty storageState so the file always exists.
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },

    // ── Unauthenticated (visitor) ────────────────────────────────────────────
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      // Skip Velo-backed specs by default. See CHROMIUM_IGNORE / VELO_BACKEND_SPECS
      // at top of file for the env override (STAGING_VELO_BACKEND=1).
      testIgnore: CHROMIUM_IGNORE,
    },

    // ── Authenticated (member) ───────────────────────────────────────────────
    // Depends on "setup" so auth.setup.ts always runs first. Specs that should
    // only run as a logged-in member live in e2e/member.spec.ts.
    {
      name: "member",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "playwright/.auth/member.json",
      },
      testMatch: /member\.spec\.ts/,
      dependencies: ["setup"],
    },
  ],
  // Skip local webServer when pointing at an external URL (prod/staging)
  ...(isProd
    ? {}
    : {
        webServer: {
          command: "npm run dev",
          url: "http://localhost:3000",
          reuseExistingServer: !process.env.CI,
        },
      }),
});
