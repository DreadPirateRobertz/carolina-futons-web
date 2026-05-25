import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act, screen } from "@testing-library/react";

// Capture the onLoad callback so tests can fire it manually.
const capturedOnLoad: { fn?: () => void } = {};
vi.mock("next/script", () => ({
  default: ({ onLoad }: { onLoad?: () => void }) => {
    if (onLoad) capturedOnLoad.fn = onLoad;
    return null;
  },
}));

// ── Helpers ────────────────────────────────────────────────────────────────

const DEGRADED_PATTERN = /security verification is temporarily unavailable/i;

function fireTurnstileLoad(errorFired = false) {
  const errorCallbackHolder: { fn?: () => void } = {};
  const mockTurnstile = {
    render: vi.fn((_, params: Record<string, unknown>) => {
      // Store the error-callback so the test can trigger it.
      if (params["error-callback"]) {
        errorCallbackHolder.fn = params["error-callback"] as () => void;
      }
      return "widget-id-1";
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  Object.defineProperty(window, "turnstile", {
    value: mockTurnstile,
    writable: true,
    configurable: true,
  });
  act(() => {
    capturedOnLoad.fn?.();
  });
  if (errorFired) {
    act(() => {
      errorCallbackHolder.fn?.();
    });
  }
  return { mockTurnstile, triggerError: () => act(() => errorCallbackHolder.fn?.()) };
}

// ── Tests: no site key ─────────────────────────────────────────────────────

describe("TurnstileWidget — no SITE_KEY", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("renders null in non-production when key absent", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    const { container } = render(<TurnstileWidget />);
    expect(container.firstChild).toBeNull();
  });

  it("renders degraded alert in production when key absent", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    render(<TurnstileWidget />);
    expect(screen.getByRole("alert")).toHaveTextContent(DEGRADED_PATTERN);
  });
});

// ── Tests: with site key ───────────────────────────────────────────────────

describe("TurnstileWidget — with SITE_KEY", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAAAAA_test_key");
    capturedOnLoad.fn = undefined;
    // Reset turnstile on window
    Object.defineProperty(window, "turnstile", {
      value: undefined,
      writable: true,
      configurable: true,
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("renders a container div (not the degraded alert) initially", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    render(<TurnstileWidget />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("calls window.turnstile.render on script load", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    render(<TurnstileWidget />);
    const { mockTurnstile } = fireTurnstileLoad();
    expect(mockTurnstile.render).toHaveBeenCalledOnce();
  });

  it("passes sitekey and error-callback to render", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    render(<TurnstileWidget />);
    const { mockTurnstile } = fireTurnstileLoad();
    const [, params] = mockTurnstile.render.mock.calls[0];
    expect(params.sitekey).toBe("0x4AAAAAAA_test_key");
    expect(typeof params["error-callback"]).toBe("function");
  });

  it("shows degraded alert when error-callback fires (e.g. error 110200)", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    render(<TurnstileWidget />);
    fireTurnstileLoad(true);
    expect(await screen.findByRole("alert")).toHaveTextContent(DEGRADED_PATTERN);
  });

  it("does not call render when window.turnstile is absent on load", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    render(<TurnstileWidget />);
    // Fire onLoad without window.turnstile set
    act(() => { capturedOnLoad.fn?.(); });
    // No render call, no crash — widget container still present
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
