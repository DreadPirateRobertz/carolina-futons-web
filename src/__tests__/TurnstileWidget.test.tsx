import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act, screen } from "@testing-library/react";

// Capture the Script callbacks so tests can fire them manually.
const capturedCallbacks: { onLoad?: () => void; onError?: () => void } = {};
vi.mock("next/script", () => ({
  default: ({ onLoad, onError }: { onLoad?: () => void; onError?: () => void }) => {
    capturedCallbacks.onLoad = onLoad;
    capturedCallbacks.onError = onError;
    return null;
  },
}));

// ── Helpers ────────────────────────────────────────────────────────────────

const DEGRADED_PATTERN = /security verification is temporarily unavailable/i;

type ErrorCallbackHolder = { fn?: () => void };
type MockTurnstile = { render: ReturnType<typeof vi.fn>; reset: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };

function setupTurnstile(): { mockTurnstile: MockTurnstile; errorCb: ErrorCallbackHolder } {
  const errorCb: ErrorCallbackHolder = {};
  const mockTurnstile = {
    render: vi.fn((_, params: { "error-callback"?: () => void }) => {
      if (params["error-callback"]) errorCb.fn = params["error-callback"];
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
  return { mockTurnstile, errorCb };
}

function fireLoad() {
  act(() => { capturedCallbacks.onLoad?.(); });
}

function fireError() {
  act(() => { capturedCallbacks.onError?.(); });
}

// ── Tests: no site key ─────────────────────────────────────────────────────

describe("TurnstileWidget — no SITE_KEY", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    capturedCallbacks.onLoad = undefined;
    capturedCallbacks.onError = undefined;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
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
    capturedCallbacks.onLoad = undefined;
    capturedCallbacks.onError = undefined;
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

  it("renders container div — no alert initially", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    render(<TurnstileWidget />);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("calls window.turnstile.render on script load", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    const { mockTurnstile } = setupTurnstile();
    render(<TurnstileWidget />);
    fireLoad();
    expect(mockTurnstile.render).toHaveBeenCalledOnce();
  });

  it("passes sitekey and error-callback to render", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    const { mockTurnstile } = setupTurnstile();
    render(<TurnstileWidget />);
    fireLoad();
    const [, params] = mockTurnstile.render.mock.calls[0];
    expect(params.sitekey).toBe("0x4AAAAAAA_test_key");
    expect(typeof params["error-callback"]).toBe("function");
  });

  it("shows degraded alert when error-callback fires (domain-not-allowed, error 110200)", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    const { errorCb } = setupTurnstile();
    render(<TurnstileWidget />);
    fireLoad();
    expect(errorCb.fn).toBeDefined();
    act(() => { errorCb.fn!(); });
    expect(await screen.findByRole("alert")).toHaveTextContent(DEGRADED_PATTERN);
  });

  it("shows degraded alert when Script onError fires (network / ad-block)", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    render(<TurnstileWidget />);
    fireError();
    expect(await screen.findByRole("alert")).toHaveTextContent(DEGRADED_PATTERN);
  });

  it("shows degraded alert when window.turnstile absent on load", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    render(<TurnstileWidget />);
    fireLoad(); // window.turnstile is undefined per beforeEach
    expect(await screen.findByRole("alert")).toHaveTextContent(DEGRADED_PATTERN);
  });

  it("guards against double-render — render called only once on double onLoad", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    const { mockTurnstile } = setupTurnstile();
    render(<TurnstileWidget />);
    fireLoad();
    fireLoad(); // StrictMode / double-invoke
    expect(mockTurnstile.render).toHaveBeenCalledOnce();
  });

  it("calls window.turnstile.remove on unmount", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    const { mockTurnstile } = setupTurnstile();
    const { unmount } = render(<TurnstileWidget />);
    fireLoad();
    unmount();
    expect(mockTurnstile.remove).toHaveBeenCalledWith("widget-id-1");
  });

  it("shows degraded alert when turnstile.render throws", async () => {
    const { TurnstileWidget } = await import("@/components/captcha/TurnstileWidget");
    setupTurnstile();
    (window.turnstile!.render as ReturnType<typeof vi.fn>).mockImplementation(() => {
      throw new Error("render error");
    });
    render(<TurnstileWidget />);
    fireLoad();
    expect(await screen.findByRole("alert")).toHaveTextContent(DEGRADED_PATTERN);
  });
});
