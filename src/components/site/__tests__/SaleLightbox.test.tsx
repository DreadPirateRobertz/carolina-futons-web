import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";

// cf-lsv4 (Stilgar 2026-05-22): the production default for SHOW_SALE_LIGHTBOX
// is `false` (hard-off until Phase-3 Wix CMS Promotions). All tests below
// exercise rendered-dialog branches — open timer, focus trap, promo chip,
// etc. — so they need the flag flipped on. Mock the flag module here at
// module scope per vitest hoisting rules. The flag-off-shortcut behavior is
// asserted separately in src/__tests__/cf-lsv4-overlay-path-aware.test.tsx
// (no mock there, so it reads the production false).
vi.mock("@/lib/feature-flags/sale-lightbox", () => ({
  SHOW_SALE_LIGHTBOX: true,
}));

// cf-8wkc: SaleLightbox now reads usePathname to gate auto-show on
// AUTO_OPEN_ROUTES (currently ["/"]). Default the mock to "/" so the
// existing visibility/promo/copy tests keep passing; the cf-8wkc-specific
// describe overrides per-test to verify non-home routes do NOT auto-open.
const mockPathname = vi.fn<() => string>(() => "/");
vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname(),
}));

import { SaleLightbox } from "@/components/site/SaleLightbox";

vi.mock("@/components/site/NewsletterSignup", () => ({
  NewsletterSignup: () => <form data-testid="newsletter-form" />,
}));

const mockWriteText = vi.fn().mockResolvedValue(undefined);

// Fixed point before SALE_END_DATE so tests don't hit the `if (expired) return` guard.
const BEFORE_SALE_END = new Date("2026-12-01T12:00:00");

beforeEach(() => {
  localStorage.clear();
  mockWriteText.mockClear();
  Object.defineProperty(navigator, "clipboard", {
    writable: true,
    configurable: true,
    value: { writeText: mockWriteText },
  });
  // cf-8wkc: reset to the home route so dialog-content tests aren't
  // blocked by the auto-open route gate.
  mockPathname.mockReturnValue("/");
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

function openLightbox() {
  vi.useFakeTimers({ now: BEFORE_SALE_END });
  render(<SaleLightbox />);
  act(() => vi.advanceTimersByTime(3500));
}

describe("SaleLightbox", () => {
  describe("visibility gate", () => {
    it("is hidden before the 3 s delay fires", () => {
      vi.useFakeTimers({ now: BEFORE_SALE_END });
      render(<SaleLightbox />);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("appears after the delay", () => {
      openLightbox();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("stays hidden when navigator.webdriver is true", () => {
      Object.defineProperty(navigator, "webdriver", {
        writable: true,
        configurable: true,
        value: true,
      });
      vi.useFakeTimers({ now: BEFORE_SALE_END });
      render(<SaleLightbox />);
      act(() => vi.advanceTimersByTime(3500));
      expect(screen.queryByRole("dialog")).toBeNull();
      Object.defineProperty(navigator, "webdriver", {
        writable: true,
        configurable: true,
        value: undefined,
      });
    });

    it("stays hidden when dismissed within the last 24 h", () => {
      vi.useFakeTimers({ now: BEFORE_SALE_END });
      localStorage.setItem("cf-promo-dismissed", String(BEFORE_SALE_END.getTime() - 1000));
      render(<SaleLightbox />);
      act(() => vi.advanceTimersByTime(3500));
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("re-shows after the 24 h cooldown has elapsed", () => {
      vi.useFakeTimers({ now: BEFORE_SALE_END });
      localStorage.setItem("cf-promo-dismissed", String(BEFORE_SALE_END.getTime() - 25 * 60 * 60 * 1000));
      render(<SaleLightbox />);
      act(() => vi.advanceTimersByTime(3500));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("stays hidden when the sale has ended", () => {
      vi.useFakeTimers({ now: new Date("2027-01-15T12:00:00") }); // after SALE_END_DATE
      render(<SaleLightbox />);
      act(() => vi.advanceTimersByTime(3500));
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  describe("promo code chip", () => {
    it("displays the promo code", () => {
      openLightbox();
      expect(screen.getByTestId("promo-code")).toHaveTextContent("SPRING25");
    });

    it("clicking copy calls clipboard.writeText with the promo code", async () => {
      openLightbox();
      await act(async () => {
        fireEvent.click(screen.getByTestId("copy-promo-code"));
      });
      expect(mockWriteText).toHaveBeenCalledWith("SPRING25");
    });

    it("copy button shows 'Copied!' after successful clipboard write", async () => {
      openLightbox();
      await act(async () => {
        fireEvent.click(screen.getByTestId("copy-promo-code"));
      });
      expect(screen.getByTestId("copy-promo-code")).toHaveTextContent("Copied!");
    });

    it("copy button reverts to 'Copy' after 2 s", async () => {
      openLightbox();
      await act(async () => {
        fireEvent.click(screen.getByTestId("copy-promo-code"));
      });
      act(() => vi.advanceTimersByTime(2001));
      expect(screen.getByTestId("copy-promo-code")).toHaveTextContent("Copy");
    });

    it("falls back to execCommand when clipboard API is unavailable", async () => {
      Object.defineProperty(navigator, "clipboard", {
        writable: true,
        configurable: true,
        value: undefined,
      });
      const execCommandMock = vi.fn().mockReturnValue(true);
      Object.defineProperty(document, "execCommand", {
        writable: true,
        configurable: true,
        value: execCommandMock,
      });
      openLightbox();
      await act(async () => {
        fireEvent.click(screen.getByTestId("copy-promo-code"));
      });
      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(screen.getByTestId("copy-promo-code")).toHaveTextContent("Copied!");
    });

    it("does not show 'Copied!' when clipboard write fails", async () => {
      mockWriteText.mockRejectedValueOnce(new Error("NotAllowedError"));
      openLightbox();
      await act(async () => {
        fireEvent.click(screen.getByTestId("copy-promo-code"));
      });
      expect(screen.getByTestId("copy-promo-code")).toHaveTextContent("Copy");
    });
  });

  describe("email capture", () => {
    it("renders the email capture section", () => {
      openLightbox();
      expect(screen.getByTestId("email-capture")).toBeInTheDocument();
    });

    it("renders the NewsletterSignup form inside the capture section", () => {
      openLightbox();
      const capture = screen.getByTestId("email-capture");
      expect(capture.querySelector("[data-testid='newsletter-form']")).toBeInTheDocument();
    });
  });

  describe("featured sale products", () => {
    it("renders Kingston Futon Frame with correct href", () => {
      openLightbox();
      expect(
        screen.getByRole("link", { name: /kingston futon frame/i }),
      ).toHaveAttribute("href", "/products/kingston-futon-frame");
    });

    it("renders Mesa Foam Mattress with correct href", () => {
      openLightbox();
      expect(
        screen.getByRole("link", { name: /mesa foam mattress/i }),
      ).toHaveAttribute("href", "/products/mesa-foam-mattress");
    });

    it("renders Sedona Futon Frame with correct href", () => {
      openLightbox();
      expect(
        screen.getByRole("link", { name: /sedona futon frame/i }),
      ).toHaveAttribute("href", "/products/sedona-futon-frame");
    });

    it("clicking a featured product closes the dialog", () => {
      openLightbox();
      fireEvent.click(screen.getByRole("link", { name: /kingston futon frame/i }));
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  describe("dismiss", () => {
    it("closes the dialog when the X button is clicked", () => {
      openLightbox();
      fireEvent.click(screen.getByRole("button", { name: /close sale popup/i }));
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it('"No thanks" button closes the dialog', () => {
      openLightbox();
      fireEvent.click(screen.getByRole("button", { name: /no thanks/i }));
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("Escape key closes the dialog", () => {
      openLightbox();
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("closes when the backdrop is clicked", () => {
      openLightbox();
      // cf-8wkc (b): backdrop is non-interactive for the first 200 ms after
      // the modal becomes visible — advance past the grace before clicking
      // so we exercise the post-grace dismiss path (the in-grace shield is
      // asserted separately in the cf-8wkc-part-b describe).
      act(() => vi.advanceTimersByTime(250));
      fireEvent.click(screen.getByTestId("lightbox-backdrop"));
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("writes a dismiss timestamp to localStorage", () => {
      openLightbox();
      fireEvent.click(screen.getByRole("button", { name: /close sale popup/i }));
      const stored = localStorage.getItem("cf-promo-dismissed");
      expect(stored).not.toBeNull();
      expect(Number(stored)).toBeGreaterThan(0);
    });
  });

  describe("auto-open route gate (cf-8wkc)", () => {
    // godfrey Playwright trace (2026-05-22): /faq accordion clicks were
    // blocked by the SaleLightbox modal that auto-opened on every route
    // 3s after mount. Only `/` (home) should trigger the auto-open — this
    // is a Spring Sale *home page* promotion, not a global interrupt.

    it("does NOT auto-open on /faq even after the 3 s delay fires", () => {
      mockPathname.mockReturnValue("/faq");
      vi.useFakeTimers({ now: BEFORE_SALE_END });
      render(<SaleLightbox />);
      act(() => vi.advanceTimersByTime(3500));
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("does NOT auto-open on any /products subtree even after the delay", () => {
      mockPathname.mockReturnValue("/products/kingston-futon-frame");
      vi.useFakeTimers({ now: BEFORE_SALE_END });
      render(<SaleLightbox />);
      act(() => vi.advanceTimersByTime(3500));
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("does NOT auto-open on /shop", () => {
      mockPathname.mockReturnValue("/shop");
      vi.useFakeTimers({ now: BEFORE_SALE_END });
      render(<SaleLightbox />);
      act(() => vi.advanceTimersByTime(3500));
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("DOES auto-open on / (home) after the delay (regression for the home-page promo intent)", () => {
      mockPathname.mockReturnValue("/");
      vi.useFakeTimers({ now: BEFORE_SALE_END });
      render(<SaleLightbox />);
      act(() => vi.advanceTimersByTime(3500));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });
  });

  describe("backdrop race-condition guard (cf-8wkc part b)", () => {
    // Stilgar pick (2026-05-22, option A): the backdrop's click→dismiss
    // handler is real UX users expect, but during the first ~200 ms after
    // the modal flashes in, a click that was already in flight on the
    // underlying page could land on the backdrop and silently dismiss
    // (without the user ever perceiving the modal). Defense in depth:
    // backdrop renders with pointer-events-none for 200 ms then becomes
    // interactive. Clicks before the grace expires are no-ops; clicks
    // after still dismiss as before.

    function openOnHome() {
      mockPathname.mockReturnValue("/");
      vi.useFakeTimers({ now: BEFORE_SALE_END });
      render(<SaleLightbox />);
      act(() => vi.advanceTimersByTime(3500));
    }

    it("renders the backdrop with pointer-events-none class immediately after open", () => {
      openOnHome();
      const backdrop = screen.getByTestId("lightbox-backdrop");
      expect(backdrop.className).toContain("pointer-events-none");
    });

    it("backdrop click during the grace window does NOT dismiss the modal", () => {
      openOnHome();
      const backdrop = screen.getByTestId("lightbox-backdrop");
      // Advance fake timer just past visible=true but well before the
      // 200 ms grace expires.
      act(() => vi.advanceTimersByTime(50));
      fireEvent.click(backdrop);
      // Modal is still mounted; pointer-events-none on backdrop means
      // the click can't trigger dismiss even if it lands.
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("backdrop becomes interactive (pointer-events-auto) after the 200 ms grace", () => {
      openOnHome();
      act(() => vi.advanceTimersByTime(250));
      const backdrop = screen.getByTestId("lightbox-backdrop");
      expect(backdrop.className).toContain("pointer-events-auto");
      expect(backdrop.className).not.toContain("pointer-events-none");
    });

    it("backdrop click AFTER the grace period dismisses the modal (preserves UX)", () => {
      openOnHome();
      act(() => vi.advanceTimersByTime(250));
      const backdrop = screen.getByTestId("lightbox-backdrop");
      fireEvent.click(backdrop);
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});
