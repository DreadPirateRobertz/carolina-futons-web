import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import type React from "react";
import AccountPage, { metadata } from "@/app/account/page";

// ── matchMedia stub (required for jsdom) ──────────────────────────────────────
beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

// ── window.location stub ──────────────────────────────────────────────────────
const originalLocation = window.location;
beforeEach(() => {
  vi.stubGlobal("location", { href: "" });
});
afterEach(() => {
  vi.stubGlobal("location", originalLocation);
  vi.restoreAllMocks();
});

// ── Helpers ───────────────────────────────────────────────────────────────────
// AccountPage is an async server component — call it directly to get its JSX.
async function renderPage(next?: string) {
  const jsx = await AccountPage({ searchParams: Promise.resolve(next ? { next } : {}) });
  return render(jsx as React.ReactElement);
}

function getSubmitButton() {
  return screen.getByRole("button", { name: /sign in/i });
}

function fillAndSubmit(email = "test@example.com", password = "secret") {
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/password/i), { target: { value: password } });
  fireEvent.submit(screen.getByRole("button", { name: /sign in/i }).closest("form")!);
}

// ── Tests ─────────────────────────────────────────────────────────────────────

// cf-3qt.8.A.F1: /account was previously a pure client component and could
// not export metadata (Next.js app-router disallows it). The page is now a
// server wrapper around <AccountSignIn> so we can assert the metadata here.
describe("AccountPage — metadata (cf-3qt.8.A.F1)", () => {
  it("exports a static Metadata object", () => {
    expect(metadata).toBeDefined();
  });

  it("sets a descriptive title containing 'Sign In' and brand", () => {
    expect(metadata.title).toMatch(/sign in/i);
    expect(metadata.title).toMatch(/carolina futons/i);
  });

  it("sets a non-trivial description (>= 40 chars)", () => {
    expect(typeof metadata.description).toBe("string");
    expect((metadata.description as string).length).toBeGreaterThanOrEqual(40);
  });
});

describe("AccountPage — rendering", () => {
  it("renders sign-in heading", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
  });

  it("renders email and password inputs", async () => {
    await renderPage();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeInTheDocument();
  });

  it("renders submit button enabled by default", async () => {
    await renderPage();
    expect(getSubmitButton()).not.toBeDisabled();
  });

  it("renders link to dashboard for already-signed-in users", async () => {
    await renderPage();
    expect(screen.getByRole("link", { name: /go to your dashboard/i })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  });

  it("no error alert visible on initial render", async () => {
    await renderPage();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("AccountPage — sign-in success", () => {
  it("redirects to redirectTo on successful login", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ ok: true, redirectTo: "/dashboard" }),
      }),
    );
    await renderPage();
    fillAndSubmit();
    await waitFor(() => {
      expect(window.location.href).toBe("/dashboard");
    });
  });

  it("posts to /api/auth/login with email, password, and callbackUrl", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true, redirectTo: "/dashboard" }),
    });
    vi.stubGlobal("fetch", fetchSpy);
    await renderPage();
    fillAndSubmit("user@test.com", "hunter2");
    await waitFor(() => expect(window.location.href).toBe("/dashboard"));
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/auth/login");
    const sent = JSON.parse(init.body as string) as { email: string; password: string };
    expect(sent.email).toBe("user@test.com");
    expect(sent.password).toBe("hunter2");
  });

  it("button shows 'Signing in…' while loading", async () => {
    let resolveFetch!: (v: unknown) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockReturnValue(new Promise((r) => (resolveFetch = r))),
    );
    await renderPage();
    fillAndSubmit();
    expect(screen.getByRole("button", { name: /signing in/i })).toBeInTheDocument();
    act(() => resolveFetch({ json: async () => ({ error: "fail" }) }));
  });

  it("button is disabled during loading", async () => {
    let resolveFetch!: (v: unknown) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockReturnValue(new Promise((r) => (resolveFetch = r))),
    );
    await renderPage();
    fillAndSubmit();
    // During loading the button text is "Signing in…" — not "Sign in"
    expect(screen.getByRole("button", { name: /signing in/i })).toBeDisabled();
    act(() => resolveFetch({ json: async () => ({ error: "fail" }) }));
  });
});

describe("AccountPage — sign-in failure", () => {
  it("shows error from API response body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ error: "Email or password is incorrect." }),
      }),
    );
    await renderPage();
    fillAndSubmit();
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByRole("alert").textContent).toMatch(/email or password/i);
  });

  it("re-enables submit button after failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ error: "fail" }),
      }),
    );
    await renderPage();
    fillAndSubmit();
    await waitFor(() => {
      expect(getSubmitButton()).not.toBeDisabled();
    });
  });

  it("shows error alert on network error (fetch throws)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    await renderPage();
    fillAndSubmit();
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
  });

  it("does NOT navigate on error response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ error: "Email or password is incorrect." }),
      }),
    );
    await renderPage();
    fillAndSubmit();
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(window.location.href).toBe("");
  });
});

describe("AccountPage — email verification pending", () => {
  it("shows verification screen when API returns email_verification_required", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ state: "email_verification_required" }),
      }),
    );
    await renderPage();
    fillAndSubmit("pending@example.com");
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /check your email/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/pending@example.com/)).toBeInTheDocument();
  });

  it("shows 'Back to sign in' link on verification screen", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ state: "email_verification_required" }),
      }),
    );
    await renderPage();
    fillAndSubmit();
    await waitFor(() => expect(screen.getByRole("heading", { name: /check your email/i })).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /back to sign in/i })).toBeInTheDocument();
  });

  it("returns to sign-in form when 'Back to sign in' is clicked", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ state: "email_verification_required" }),
      }),
    );
    await renderPage();
    fillAndSubmit();
    await waitFor(() => expect(screen.getByRole("heading", { name: /check your email/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /back to sign in/i }));
    expect(screen.getByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
  });
});

// Lock in that every failure-path invokes console.error so errors surface
// to devtools / Sentry's global error handler.
describe("AccountPage — catch-path logging", () => {
  it("console.errors the network failure in catch", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const thrown = new Error("network down");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(thrown));
    await renderPage();
    fillAndSubmit();
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(spy).toHaveBeenCalled();
    const args = spy.mock.calls[spy.mock.calls.length - 1];
    expect(args.some((a) => a === thrown)).toBe(true);
  });

  it("console.errors on unexpected response shape", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ json: async () => ({ unexpected: true }) }),
    );
    await renderPage();
    fillAndSubmit();
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(spy).toHaveBeenCalled();
  });
});

// Pins the logError migration so an accidental revert to a bare
// console.error("[AccountSignIn] …") (or to a string-interpolated prefix
// that bypasses the helper) fails loudly. Asserts on the console.error
// sink because logError forwards there in every env; the Sentry forwarder
// is prod-only and unit-tested in log.test.ts.
describe("AccountSignIn — logError migration", () => {
  it("emits the bracketed '[AccountSignIn] login failed' prefix when fetch rejects", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const thrown = new Error("network down");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(thrown));
    await renderPage();
    fillAndSubmit();
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toBe("[AccountSignIn] login failed");
    expect(spy.mock.calls[0]![1]).toBe(thrown);
  });

  it("forwards non-Error throws (string reason) as the second arg, unchanged", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue("boom-string"));
    await renderPage();
    fillAndSubmit();
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toBe("[AccountSignIn] login failed");
    expect(spy.mock.calls[0]![1]).toBe("boom-string");
  });

  it("does NOT log on the email-verification-required branch (not a failure)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ state: "email_verification_required" }),
      }),
    );
    await renderPage();
    fillAndSubmit();
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: /check your email/i }),
      ).toBeInTheDocument(),
    );
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("AccountPage — ?next= redirect (cf-w5ks)", () => {
  it("redirects to ?next= after successful login when next is a safe internal path", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ ok: true, redirectTo: "/dashboard/wishlist" }),
      }),
    );
    await renderPage("/dashboard/wishlist");
    fillAndSubmit();
    await waitFor(() => {
      expect(window.location.href).toBe("/dashboard/wishlist");
    });
  });

  it("sends the ?next= path as callbackUrl in the login request", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true, redirectTo: "/dashboard/orders" }),
    });
    vi.stubGlobal("fetch", fetchSpy);
    await renderPage("/dashboard/orders");
    fillAndSubmit();
    await waitFor(() => expect(window.location.href).toBe("/dashboard/orders"));
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const sent = JSON.parse(init.body as string) as { callbackUrl: string };
    expect(sent.callbackUrl).toBe("/dashboard/orders");
  });

  it("falls back to /dashboard when no ?next= provided", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ ok: true, redirectTo: "/dashboard" }),
      }),
    );
    await renderPage();
    fillAndSubmit();
    await waitFor(() => {
      expect(window.location.href).toBe("/dashboard");
    });
  });

  it("rejects protocol-relative ?next= and redirects to /dashboard instead", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchSpy);
    await renderPage("//evil.example.com");
    fillAndSubmit();
    await waitFor(() => expect(window.location.href).toBe("/dashboard"));
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const sent = JSON.parse(init.body as string) as { callbackUrl: string };
    expect(sent.callbackUrl).toBe("/dashboard");
  });

  it("rejects absolute URL ?next= and redirects to /dashboard instead", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchSpy);
    await renderPage("https://evil.example.com/steal");
    fillAndSubmit();
    await waitFor(() => expect(window.location.href).toBe("/dashboard"));
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const sent = JSON.parse(init.body as string) as { callbackUrl: string };
    expect(sent.callbackUrl).toBe("/dashboard");
  });

  it("rejects backslash-prefixed ?next= to block browser slash-normalization bypass", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchSpy);
    await renderPage("/\\evil.example.com");
    fillAndSubmit();
    await waitFor(() => expect(window.location.href).toBe("/dashboard"));
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const sent = JSON.parse(init.body as string) as { callbackUrl: string };
    expect(sent.callbackUrl).toBe("/dashboard");
  });

  it("falls back to /dashboard when server returns ok:true without redirectTo", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchSpy);
    await renderPage("/dashboard/wishlist");
    fillAndSubmit();
    await waitFor(() => expect(window.location.href).toBe("/dashboard"));
    const [, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    const sent = JSON.parse(init.body as string) as { callbackUrl: string };
    expect(sent.callbackUrl).toBe("/dashboard/wishlist");
  });

  it("rejects a malicious redirectTo from the server response (defense in depth)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        json: async () => ({ ok: true, redirectTo: "https://evil.example.com" }),
      }),
    );
    await renderPage("/dashboard");
    fillAndSubmit();
    await waitFor(() => expect(window.location.href).toBeTruthy());
    expect(window.location.href).toBe("/dashboard");
  });
});

// Convoy E polish — AccountSignIn form. Three behavioural changes pinned:
//   1. Auto-clear the inline error the moment the user begins editing
//      either input (pre-polish the red banner sat until next submit
//      even after the user had already corrected the typo).
//   2. Wire aria-describedby on the inputs to the error <p>'s id so
//      screen readers announce "this input has this error" in the same
//      a11y tree as the input.
//   3. aria-invalid on both inputs whenever the error is visible (drives
//      the polish-pass red-border + softer ring focus state).
describe("AccountPage — error UX polish (Convoy E)", () => {
  it("auto-clears the inline error when the user starts editing email", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        json: async () => ({ error: "Email or password is incorrect." }),
      }),
    );
    await renderPage();
    fillAndSubmit("a@b.com", "wrong");
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());

    // User corrects the email — the alert must clear immediately, not
    // wait until the next submit attempt.
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "a-corrected@b.com" },
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("auto-clears the inline error when the user starts editing password", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        json: async () => ({ error: "Email or password is incorrect." }),
      }),
    );
    await renderPage();
    fillAndSubmit("a@b.com", "wrong");
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "correct-now" },
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("wires aria-describedby + aria-invalid to both inputs when an error is shown", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({
        json: async () => ({ error: "Email or password is incorrect." }),
      }),
    );
    await renderPage();
    fillAndSubmit("a@b.com", "wrong");
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());

    const errorEl = screen.getByTestId("account-signin-error");
    const errorId = errorEl.id;
    expect(errorId).toBeTruthy();
    expect(screen.getByLabelText(/email/i)).toHaveAttribute(
      "aria-describedby",
      errorId,
    );
    expect(screen.getByLabelText(/email/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByLabelText(/password/i)).toHaveAttribute(
      "aria-describedby",
      errorId,
    );
    expect(screen.getByLabelText(/password/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("does NOT set aria-invalid before an error has appeared (clean initial render)", async () => {
    await renderPage();
    expect(screen.getByLabelText(/email/i)).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText(/password/i)).not.toHaveAttribute(
      "aria-invalid",
    );
  });
});

// cfw-2qp: /account?reset=sent — forgot-password confirmation banner
describe("AccountPage — reset-sent banner (cfw-2qp)", () => {
  it("renders a polite status banner when ?reset=sent is present", async () => {
    const jsx = await AccountPage({
      searchParams: Promise.resolve({ reset: "sent" }),
    });
    render(jsx as React.ReactElement);
    const banner = screen.getByTestId("account-reset-sent-banner");
    expect(banner).toBeInTheDocument();
    expect(banner).toHaveAttribute("role", "status");
    expect(banner).toHaveTextContent(/password-reset link/i);
  });

  it("does NOT render a reset banner on a bare /account visit", async () => {
    await renderPage();
    expect(
      screen.queryByTestId("account-reset-sent-banner"),
    ).not.toBeInTheDocument();
  });
});
