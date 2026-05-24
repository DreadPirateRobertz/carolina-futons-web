// cf-lsv4: tests for the shared path-aware overlay-suppression hook.
//
// Why this test file exists:
//   The cf-369 fix added a path guard to CompareBar but didn't generalise it,
//   so SaleLightbox / ConsentBanner / PwaInstallBanner / EmailCapturePopup all
//   kept rendering over /compare (Stilgar's "quick-fix overlay" complaint).
//   useHiddenOnRoutes is the single place that pattern lives now; every
//   global-mounted overlay consumes it. Exhaustive coverage of the matching
//   semantics (exact match, no prefix, multi-route, empty list) guards against
//   future overlays accidentally bypassing the gate via subtle hook misuse.

import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const mockPathname = vi.fn<() => string>(() => "/shop");
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
}));

import {
  useHiddenOnRoutes,
  OVERLAY_EXCLUDED_ROUTES,
} from "@/lib/hooks/useHiddenOnRoutes";

beforeEach(() => {
  mockPathname.mockReturnValue("/shop");
});

describe("useHiddenOnRoutes", () => {
  it("returns true when pathname matches an excluded route", () => {
    mockPathname.mockReturnValue("/compare");
    const { result } = renderHook(() => useHiddenOnRoutes(["/compare"]));
    expect(result.current).toBe(true);
  });

  it("returns false when pathname does not match any excluded route", () => {
    mockPathname.mockReturnValue("/shop/futon-frames");
    const { result } = renderHook(() => useHiddenOnRoutes(["/compare"]));
    expect(result.current).toBe(false);
  });

  it("matches exactly — prefix matches do NOT exclude", () => {
    // /compare/popular-futons is a distinct page that may want the overlays;
    // gating only triggers on the exact pinned route.
    mockPathname.mockReturnValue("/compare/popular-futons");
    const { result } = renderHook(() => useHiddenOnRoutes(["/compare"]));
    expect(result.current).toBe(false);
  });

  it("matches any of multiple routes", () => {
    mockPathname.mockReturnValue("/checkout");
    const { result } = renderHook(() =>
      useHiddenOnRoutes(["/compare", "/checkout"]),
    );
    expect(result.current).toBe(true);
  });

  it("returns false on an empty route list", () => {
    mockPathname.mockReturnValue("/compare");
    const { result } = renderHook(() => useHiddenOnRoutes([]));
    expect(result.current).toBe(false);
  });

  it("returns false when pathname is null (during early routing transitions)", () => {
    mockPathname.mockReturnValue(null as unknown as string);
    const { result } = renderHook(() => useHiddenOnRoutes(["/compare"]));
    expect(result.current).toBe(false);
  });
});

describe("useHiddenOnRoutes — prefix matching (cfw-g8cr)", () => {
  // cfw-g8cr extends the hook with an optional `prefixes` arg so privacy
  // gating can cover entire route subtrees like /dashboard/* without
  // enumerating every leaf. Existing call sites that only pass `routes`
  // remain unchanged.

  it("returns true when pathname is exactly the prefix", () => {
    // /dashboard (without trailing slash) should match prefix "/dashboard"
    // because the bare route is privacy-sensitive in its own right.
    mockPathname.mockReturnValue("/dashboard");
    const { result } = renderHook(() =>
      useHiddenOnRoutes([], ["/dashboard"]),
    );
    expect(result.current).toBe(true);
  });

  it("returns true when pathname is prefix + /<anything>", () => {
    mockPathname.mockReturnValue("/dashboard/orders");
    const { result } = renderHook(() =>
      useHiddenOnRoutes([], ["/dashboard"]),
    );
    expect(result.current).toBe(true);
  });

  it("returns true for deeply-nested matches under the prefix", () => {
    mockPathname.mockReturnValue("/dashboard/orders/2026/123");
    const { result } = renderHook(() =>
      useHiddenOnRoutes([], ["/dashboard"]),
    );
    expect(result.current).toBe(true);
  });

  it("does NOT match sibling routes that share a string prefix only (e.g. /dashboardly)", () => {
    // Strict prefix check — pathname must equal the prefix OR start with
    // prefix + "/" — protects against false matches on accidentally
    // similar route names.
    mockPathname.mockReturnValue("/dashboardly");
    const { result } = renderHook(() =>
      useHiddenOnRoutes([], ["/dashboard"]),
    );
    expect(result.current).toBe(false);
  });

  it("combines exact routes + prefixes — either match triggers true", () => {
    mockPathname.mockReturnValue("/signup");
    const { result } = renderHook(() =>
      useHiddenOnRoutes(["/signup"], ["/dashboard"]),
    );
    expect(result.current).toBe(true);
  });

  it("returns false when neither exact nor prefix match", () => {
    mockPathname.mockReturnValue("/shop");
    const { result } = renderHook(() =>
      useHiddenOnRoutes(["/signup"], ["/dashboard"]),
    );
    expect(result.current).toBe(false);
  });

  it("treats missing prefixes argument as exact-only (back-compat)", () => {
    // Existing cf-lsv4 call sites pass only the exact route list and must
    // keep working without modification.
    mockPathname.mockReturnValue("/dashboard/orders");
    const { result } = renderHook(() =>
      useHiddenOnRoutes(["/compare"]),
    );
    expect(result.current).toBe(false);
  });
});

describe("OVERLAY_EXCLUDED_ROUTES", () => {
  // cf-lsv4 default suppression set — Stilgar-pinned routes where every
  // floating overlay (CompareBar + Sale/Consent/Pwa/EmailCapture) must hide.
  it("includes /compare (the page IS the comparison table)", () => {
    expect(OVERLAY_EXCLUDED_ROUTES).toContain("/compare");
  });

  it("includes /checkout (modal interruptions kill conversion)", () => {
    expect(OVERLAY_EXCLUDED_ROUTES).toContain("/checkout");
  });

  it("includes /cart (Stilgar 2026-05-22 — overlays compete with cart-review)", () => {
    expect(OVERLAY_EXCLUDED_ROUTES).toContain("/cart");
  });

  it("includes /design-a-room (Stilgar 2026-05-22 — scene builder needs full surface)", () => {
    expect(OVERLAY_EXCLUDED_ROUTES).toContain("/design-a-room");
  });
});
