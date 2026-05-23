// cf-lsv4: integration tests for the 4 overlays adopted into the shared
// useHiddenOnRoutes gate. CompareBar already had per-test coverage of its
// cf-369 pathname check (see CompareBar.test.tsx) — left untouched because
// the refactor preserves the same observable behavior.
//
// Each describe drives the overlay into the state where it WOULD render,
// then asserts /compare hides it anyway. Catches the regression class where
// a future edit removes the hook call but leaves other gates in place: an
// overlay-not-rendered-for-other-reasons test would silently pass.

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

const mockPathname = vi.fn<() => string>(() => "/shop");
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
}));

// ConsentBanner imports a server action; mock it to a no-op so render
// doesn't try to invoke a network call. Hoisted to module scope per vitest
// rules — see https://vitest.dev/guide/mocking/modules#how-it-works.
vi.mock("@/app/actions/consent", () => ({
  setConsentChoice: vi.fn().mockResolvedValue({ ok: true }),
}));

beforeEach(() => {
  mockPathname.mockReturnValue("/shop");
  window.localStorage.clear();
  Object.defineProperty(document, "cookie", { writable: true, value: "" });
});

afterEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

// ───────────────────────────────────────────────────────────────────────
// ConsentBanner — bottom-anchored bar; visible when cookie choice="unknown"
// ───────────────────────────────────────────────────────────────────────
describe("ConsentBanner — cf-lsv4 path-aware suppression", () => {
  it("renders the banner on a non-excluded route when cookie is unset", async () => {
    mockPathname.mockReturnValue("/shop");
    const { ConsentBanner } = await import(
      "@/components/analytics/ConsentBanner"
    );
    render(<ConsentBanner />);
    expect(await screen.findByRole("button", { name: /accept/i })).toBeInTheDocument();
  });

  it.each(["/compare", "/checkout", "/cart", "/design-a-room"])(
    "hides the banner on %s even when cookie is unset",
    async (route) => {
      mockPathname.mockReturnValue(route);
      const { ConsentBanner } = await import(
        "@/components/analytics/ConsentBanner"
      );
      const { container } = render(<ConsentBanner />);
      expect(container.firstChild).toBeNull();
    },
  );
});

// ───────────────────────────────────────────────────────────────────────
// PwaInstallBanner — bottom-anchored; visible when beforeinstallprompt fires
// ───────────────────────────────────────────────────────────────────────
describe("PwaInstallBanner — cf-lsv4 path-aware suppression", () => {
  function firePrompt() {
    const event = new Event("beforeinstallprompt") as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
      platforms: string[];
    };
    event.prompt = vi.fn().mockResolvedValue(undefined);
    event.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });
    Object.defineProperty(event, "platforms", { value: ["web"] });
    act(() => {
      window.dispatchEvent(event);
    });
  }

  it("renders the banner on a non-excluded route after beforeinstallprompt", async () => {
    mockPathname.mockReturnValue("/shop");
    const { PwaInstallBanner } = await import(
      "@/components/site/PwaInstallBanner"
    );
    render(<PwaInstallBanner />);
    firePrompt();
    await waitFor(() => {
      expect(screen.getByLabelText(/install carolina futons app/i)).toBeInTheDocument();
    });
  });

  it.each(["/compare", "/checkout", "/cart", "/design-a-room"])(
    "hides the banner on %s even after beforeinstallprompt",
    async (route) => {
      mockPathname.mockReturnValue(route);
      const { PwaInstallBanner } = await import(
        "@/components/site/PwaInstallBanner"
      );
      const { container } = render(<PwaInstallBanner />);
      firePrompt();
      // Give React a tick to apply the deferredPrompt state update.
      await act(async () => { await Promise.resolve(); });
      expect(container.firstChild).toBeNull();
    },
  );
});

// ───────────────────────────────────────────────────────────────────────
// SaleLightbox — fixed inset-0 z-50 FULL VIEWPORT modal.
//
// cf-lsv4 (Stilgar 2026-05-22): the module-level SHOW_SALE_LIGHTBOX flag
// is hard-off until a real sale catalog lands (Wix CMS Promotions). While
// that flag is false the dialog returns null regardless of route or open
// timer — so the route-aware gate inside this component is dead code in
// production but still wired so a flag flip restores the full behavior
// in one diff.
//
// When SHOW_SALE_LIGHTBOX is flipped back on, restore the per-route gate
// tests (template: see PwaInstallBanner / EmailCapturePopup / ConsentBanner
// it.each blocks above).
// ───────────────────────────────────────────────────────────────────────
describe("SaleLightbox — cf-lsv4 hard-off flag", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["/", "/shop", "/compare", "/checkout", "/cart", "/design-a-room"])(
    "renders nothing on %s while SHOW_SALE_LIGHTBOX is false (timer would fire)",
    async (route) => {
      mockPathname.mockReturnValue(route);
      const { SaleLightbox } = await import(
        "@/components/site/SaleLightbox"
      );
      const { container } = render(<SaleLightbox />);
      // Past the 3s DELAY_MS — verifies the flag pre-empts even after the
      // visibility timer would have set visible=true.
      act(() => {
        vi.advanceTimersByTime(3_500);
      });
      expect(container.firstChild).toBeNull();
    },
  );
});

// ───────────────────────────────────────────────────────────────────────
// EmailCapturePopup — scroll-triggered modal; force visible by spying on
// useState's setter is brittle; instead, dispatch a synthetic scroll past
// the engagement threshold.
// ───────────────────────────────────────────────────────────────────────
describe("EmailCapturePopup — cf-lsv4 path-aware suppression", () => {
  function scrollPastEngagementThreshold() {
    // ENGAGEMENT_SCROLL_PX_FACTOR = 1, so cross one viewport.
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: window.innerHeight + 50,
    });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
  }

  it.each(["/compare", "/checkout", "/cart", "/design-a-room"])(
    "hides on %s even after engagement scroll",
    async (route) => {
      mockPathname.mockReturnValue(route);
      const { EmailCapturePopup } = await import(
        "@/components/site/EmailCapturePopup"
      );
      const { container } = render(<EmailCapturePopup />);
      scrollPastEngagementThreshold();
      expect(container.firstChild).toBeNull();
    },
  );
});
