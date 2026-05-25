// cf-lmix: integration tests for the consent-banner pixel gate.
//
// Stilgar directive: pixels (GA4 / Meta / Pinterest / TikTok) must NOT
// bootstrap until the user has accepted the consent banner. Before
// acceptance the cf_consent cookie is absent ("unknown") and pixels must
// return null. After acceptance the cookie is set to "granted" and pixels
// must render their script tags.
//
// Pattern mirrors cfw-g8cr-privacy-pixel-gate.test.tsx — driving each
// pixel into the would-render state (env var set, non-privacy route) then
// asserting the consent gate overrides rendering.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, act } from "@testing-library/react";
import type React from "react";

import { CONSENT_CHANGED_EVENT } from "@/lib/hooks/useConsentState";

const mockPathname = vi.fn<() => string>(() => "/shop");
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
  useSearchParams: () => new URLSearchParams(),
}));

// next/script wrapped so we can detect rendered output without exercising
// Next's script-loader. The mock emits a plain script element.
vi.mock("next/script", () => ({
  default: (props: { id?: string; src?: string; strategy?: string }) => (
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
  vi.stubEnv("NEXT_PUBLIC_GA4_MEASUREMENT_ID", "G-E88HTNX5RJ");
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "1234567890123456");
  vi.stubEnv("NEXT_PUBLIC_PINTEREST_TAG_ID", "2612345678901");
  vi.stubEnv("NEXT_PUBLIC_TIKTOK_PIXEL_ID", "C4ABCDEFGHIJKLMNOPQR");
  // Start with no consent cookie — "unknown" state.
  document.cookie = "cf_consent=; max-age=0";
});

afterEach(() => {
  document.cookie = "cf_consent=; max-age=0";
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const PIXEL_CASES = [
  { name: "GA4Tag", importPath: "@/components/analytics/GA4Tag" as const },
  { name: "MetaPixel", importPath: "@/components/analytics/MetaPixel" as const },
  { name: "PinterestTag", importPath: "@/components/analytics/PinterestTag" as const },
  { name: "TikTokPixel", importPath: "@/components/analytics/TikTokPixel" as const },
];

describe("cf-lmix — consent pixel gate", () => {
  for (const pixel of PIXEL_CASES) {
    describe(pixel.name, () => {
      it("returns null when cf_consent cookie is absent (unknown state)", async () => {
        // No cookie set — "unknown" state.
        const mod = (await import(pixel.importPath)) as Record<
          string,
          () => React.ReactNode
        >;
        const Component = mod[pixel.name];
        const { container } = render(<Component />);
        expect(container.firstChild).toBeNull();
      });

      it("returns null when cf_consent=denied", async () => {
        document.cookie = "cf_consent=denied";
        const mod = (await import(pixel.importPath)) as Record<
          string,
          () => React.ReactNode
        >;
        const Component = mod[pixel.name];
        const { container } = render(<Component />);
        expect(container.firstChild).toBeNull();
      });

      it("renders script tags when cf_consent=granted", async () => {
        document.cookie = "cf_consent=granted";
        const mod = (await import(pixel.importPath)) as Record<
          string,
          () => React.ReactNode
        >;
        const Component = mod[pixel.name];
        const { container } = render(<Component />);
        expect(container.firstChild).not.toBeNull();
      });

      it("renders script tags after CONSENT_CHANGED_EVENT is dispatched with granted cookie", async () => {
        // Simulate the live Accept-All flow: cookie absent → user clicks
        // Accept → cookie set → event dispatched → component re-renders.
        const mod = (await import(pixel.importPath)) as Record<
          string,
          () => React.ReactNode
        >;
        const Component = mod[pixel.name];
        const { container } = render(<Component />);
        expect(container.firstChild).toBeNull();

        // Simulate ConsentBanner's applyChoice: set cookie then dispatch.
        document.cookie = "cf_consent=granted";
        act(() => {
          window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT));
        });

        expect(container.firstChild).not.toBeNull();
      });

      it("returns null after revoke: granted→denied via CONSENT_CHANGED_EVENT", async () => {
        // Simulate a user revoking consent mid-session (e.g. via preferences
        // page). Pixel should disappear without a reload.
        document.cookie = "cf_consent=granted";
        const mod = (await import(pixel.importPath)) as Record<
          string,
          () => React.ReactNode
        >;
        const Component = mod[pixel.name];
        const { container } = render(<Component />);
        expect(container.firstChild).not.toBeNull();

        document.cookie = "cf_consent=denied";
        act(() => {
          window.dispatchEvent(new CustomEvent(CONSENT_CHANGED_EVENT));
        });

        expect(container.firstChild).toBeNull();
      });

      it("renders when cf_consent is a valid granular JSON grant map (cf-yt6r format)", async () => {
        // The cf-yt6r extension stores per-signal consent as JSON. Ensure pixels
        // treat a fully-granted JSON map as "granted" (not "unknown").
        const grantMap = JSON.stringify({
          analytics_storage: "granted",
          ad_storage: "granted",
          ad_user_data: "granted",
          ad_personalization: "granted",
        });
        document.cookie = `cf_consent=${encodeURIComponent(grantMap)}`;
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
