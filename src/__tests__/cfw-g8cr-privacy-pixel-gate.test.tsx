// cfw-g8cr: integration tests for the privacy pixel gate.
//
// Stilgar directive (2026-05-22): no FB / GA / Pinterest / TikTok beacons
// on member-identifiable routes (account, signup, forgot-password,
// /dashboard subtree). The route set lives in src/lib/hooks/useHiddenOnRoutes.ts
// (PRIVACY_EXCLUDED_ROUTES + PRIVACY_EXCLUDED_PREFIXES); each pixel
// component calls useHiddenOnRoutes and short-circuits to null when it
// returns true.
//
// This test drives each pixel into the would-render state (env var set so
// the pixel ID check passes) and asserts every privacy route hides the
// pixel — catches the regression class where a new pixel ships without
// calling the hook OR where the route set drifts in one consumer.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render } from "@testing-library/react";
import type React from "react";

const mockPathname = vi.fn<() => string>(() => "/shop");
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useSearchParams: () => new URLSearchParams(),
}));

// next/script wraps to a plain element so we can detect rendered output
// without exercising Next's script-loader.
vi.mock("next/script", () => ({
  default: (props: {
    id?: string;
    src?: string;
    dangerouslySetInnerHTML?: { __html: string };
  }) => (
    <script
      data-testid="next-script"
      data-script-id={props.id}
      data-src={props.src ?? ""}
    />
  ),
}));

beforeEach(() => {
  vi.resetModules();
  mockPathname.mockReturnValue("/shop");
  // Stub every pixel env var so each component would normally render.
  vi.stubEnv("NEXT_PUBLIC_GA4_MEASUREMENT_ID", "G-E88HTNX5RJ");
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "1234567890123456");
  vi.stubEnv("NEXT_PUBLIC_PINTEREST_TAG_ID", "2612345678901");
  vi.stubEnv("NEXT_PUBLIC_TIKTOK_PIXEL_ID", "C4ABCDEFGHIJKLMNOPQR");
  // cf-lmix: consent gate must be satisfied so we can test the privacy route
  // gate in isolation. Set cf_consent=granted so pixels reach the route check.
  document.cookie = "cf_consent=granted";
});

afterEach(() => {
  document.cookie = "cf_consent=; max-age=0";
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

// Routes pinned in the hook's PRIVACY_EXCLUDED_ROUTES / _PREFIXES sets.
// Repeated here as literals (not imports) so the spec asserts the rendered
// contract independently of the source constants — a refactor that drops a
// route from the constant must also drop it here, surfacing the change.
const PRIVACY_ROUTES = [
  "/account",
  "/account/forgot-password",
  "/signup",
  "/dashboard", // bare prefix match
  "/dashboard/orders", // subtree match
  "/dashboard/profile", // subtree match
] as const;

const PIXEL_CASES = [
  { name: "GA4Tag", importPath: "@/components/analytics/GA4Tag" as const },
  { name: "MetaPixel", importPath: "@/components/analytics/MetaPixel" as const },
  { name: "PinterestTag", importPath: "@/components/analytics/PinterestTag" as const },
  { name: "TikTokPixel", importPath: "@/components/analytics/TikTokPixel" as const },
];

describe("cfw-g8cr — pixel privacy gate", () => {
  for (const pixel of PIXEL_CASES) {
    describe(pixel.name, () => {
      it("renders on a non-privacy route (env var set)", async () => {
        mockPathname.mockReturnValue("/shop");
        const mod = (await import(pixel.importPath)) as Record<
          string,
          () => React.ReactNode
        >;
        const Component = mod[pixel.name];
        const { container } = render(<Component />);
        expect(container.firstChild).not.toBeNull();
      });

      it.each(PRIVACY_ROUTES)(
        "hides on %s even when env var is set",
        async (route) => {
          mockPathname.mockReturnValue(route);
          const mod = (await import(pixel.importPath)) as Record<
            string,
            () => React.ReactNode
          >;
          const Component = mod[pixel.name];
          const { container } = render(<Component />);
          expect(container.firstChild).toBeNull();
        },
      );

      it("does NOT match /dashboardly (sibling route that shares the /dashboard string prefix)", async () => {
        // Guards against the loose-startsWith bug where the prefix matcher
        // would incorrectly suppress pixels on unrelated routes that
        // happen to share a string prefix with /dashboard.
        mockPathname.mockReturnValue("/dashboardly");
        const mod = (await import(pixel.importPath)) as Record<
          string,
          () => React.ReactNode
        >;
        const Component = mod[pixel.name];
        const { container } = render(<Component />);
        expect(container.firstChild).not.toBeNull();
      });
    });
  }
});
