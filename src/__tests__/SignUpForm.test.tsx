import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SignUpForm } from "@/components/account/SignUpForm";

const mockFetch = vi.fn();
global.fetch = mockFetch;

function fillForm(
  email = "new@example.com",
  password = "password123",
  confirm = "password123",
) {
  fireEvent.change(screen.getByLabelText(/^email$/i), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText(/^password$/i), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText(/confirm password/i), {
    target: { value: confirm },
  });
}

describe("SignUpForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders heading and three fields", () => {
    render(<SignUpForm />);
    expect(
      screen.getByRole("heading", { name: /create an account/i }),
    ).toBeTruthy();
    expect(screen.getByLabelText(/^email$/i)).toBeTruthy();
    expect(screen.getByLabelText(/^password$/i)).toBeTruthy();
    expect(screen.getByLabelText(/confirm password/i)).toBeTruthy();
  });

  it("has a link to /account for existing members", () => {
    render(<SignUpForm />);
    const link = screen.getByRole("link", { name: /sign in/i });
    expect(link.getAttribute("href")).toBe("/account");
  });

  it("shows error when passwords do not match", async () => {
    render(<SignUpForm />);
    fillForm("a@b.com", "password123", "different");
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/do not match/i);
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("shows error when password is too short", async () => {
    render(<SignUpForm />);
    fillForm("a@b.com", "short", "short");
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/8 characters/i);
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("shows verify-email screen on email_verification_required", async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ state: "email_verification_required" }),
    });
    render(<SignUpForm />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /check your email/i }),
      ).toBeTruthy();
    });
  });

  // cfw-aik: legacy registered_sign_in_required state must NOT render
  // 'Account created. Sign in to continue.' because subsequent sign-in
  // silently fails. Collapse onto the verify-email screen instead.
  it("shows verify-email screen on legacy registered_sign_in_required", async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ state: "registered_sign_in_required" }),
    });
    render(<SignUpForm />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: /check your email/i }),
      ).toBeTruthy();
    });
    expect(
      screen.queryByRole("heading", { name: /^account created$/i }),
    ).toBeNull();
  });

  it("redirects to /dashboard on success", async () => {
    const assign = vi.fn();
    Object.defineProperty(window, "location", {
      writable: true,
      value: { href: "" },
    });
    Object.defineProperty(window.location, "href", {
      set: assign,
      configurable: true,
    });
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ ok: true, redirectTo: "/dashboard" }),
    });
    render(<SignUpForm />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("shows API error message", async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({
        error: "An account with that email already exists.",
      }),
    });
    render(<SignUpForm />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/already exists/i);
    });
  });

  it("shows generic error on fetch failure", async () => {
    mockFetch.mockRejectedValueOnce(new Error("network"));
    render(<SignUpForm />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/please try again/i);
    });
  });

  it("shows generic error when API returns empty body (unexpected_response path)", async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({}),
    });
    render(<SignUpForm />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/please try again/i);
    });
  });

  it("verify screen has a Back button that returns to the form", async () => {
    mockFetch.mockResolvedValueOnce({
      json: async () => ({ state: "email_verification_required" }),
    });
    render(<SignUpForm />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /check your email/i })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: /back to sign up/i }));
    expect(screen.getByRole("heading", { name: /create an account/i })).toBeTruthy();
  });

  it("disables button while loading", async () => {
    let resolve: (v: unknown) => void;
    mockFetch.mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      }),
    );
    render(<SignUpForm />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    expect(
      screen.getByRole("button", { name: /creating account/i }),
    ).toBeDisabled();
    resolve!({ json: async () => ({ error: "done" }) });
  });

  it("page metadata: /signup page renders SignUpForm", async () => {
    const { default: SignUpPage } = await import("@/app/signup/page");
    const { container } = render(<SignUpPage />);
    expect(
      container.querySelector("form"),
    ).not.toBeNull();
  });

  // -------------------------------------------------------------------
  // cfw-04if · password-strength hint + a11y announce (Convoy E follow-up)
  //
  // Convoy E (PR #997) deliberately deferred a password-strength hint
  // because it's a sign-up concern, not a sign-in concern. cfw-04if
  // back-fills the gap with a 3-tier indicator scored off length +
  // character class diversity (zxcvbn would be too heavy for the
  // sign-up bundle). The Convoy E aria-invalid/aria-describedby +
  // auto-clear + motion-safe error-animation pattern is mirrored here.
  // -------------------------------------------------------------------
  describe("password-strength hint (cfw-04if)", () => {
    it("renders a static hint with the specific copy under the password field", () => {
      render(<SignUpForm />);
      const password = screen.getByLabelText(/^password$/i);
      // The hint copy is canonical: it tells users WHAT counts toward
      // strength so they can self-correct without guessing.
      const hint = screen.getByText(
        /use 8\+ characters with a mix of letters and numbers/i,
      );
      expect(hint).toBeTruthy();
      // The input must be tethered to the hint via aria-describedby so
      // screen-readers announce the hint as input help text.
      const describedBy = password.getAttribute("aria-describedby") ?? "";
      expect(describedBy.split(/\s+/)).toContain(hint.id);
    });

    it("hides the strength meter when the password field is empty", () => {
      render(<SignUpForm />);
      // No meter on first paint — would be noise before the user has
      // typed anything.
      expect(screen.queryByTestId("password-strength-meter")).toBeNull();
    });

    it("exposes a polite aria-live region for tier-change announcement", () => {
      render(<SignUpForm />);
      const live = screen.getByTestId("password-strength-live");
      // aria-live="polite" so screen-readers narrate the change without
      // interrupting current speech. role="status" makes the region
      // discoverable as an a11y status surface.
      expect(live.getAttribute("aria-live")).toBe("polite");
      expect(live.getAttribute("role")).toBe("status");
    });

    // it.each pins the scoring rules (length + char-class diversity).
    // These pairs ARE the spec — a flipped expectation surfaces as a
    // failing structural assertion, not a quietly-passing implementation
    // change. (cf. feedback_tdd_first: structural locks beat single-flip
    // tests for regression beads.)
    it.each([
      // [password, expected tier]
      ["short", "weak"], // length < 8
      ["abcdefgh", "weak"], // 8 chars, 1 class (letters only)
      ["12345678", "weak"], // 8 chars, 1 class (digits only)
      ["abcd1234", "okay"], // 8 chars, 2 classes (letters + numbers)
      ["abcdef!@#", "okay"], // 9 chars, 2 classes (letters + symbols)
      ["abcd1234efgh", "strong"], // 12 chars, 2 classes → length unlock
      ["Abcd1234!", "strong"], // 9 chars, 3 classes → diversity unlock
    ] as const)(
      "scores %j as %s",
      async (password, expectedTier) => {
        render(<SignUpForm />);
        fireEvent.change(screen.getByLabelText(/^password$/i), {
          target: { value: password },
        });
        const meter = await screen.findByTestId("password-strength-meter");
        expect(meter.getAttribute("data-tier")).toBe(expectedTier);
      },
    );

    it("announces tier label in the aria-live region as the user types", () => {
      render(<SignUpForm />);
      fireEvent.change(screen.getByLabelText(/^password$/i), {
        target: { value: "abcd1234" },
      });
      const live = screen.getByTestId("password-strength-live");
      // Label must be human-readable, not just a data attribute. Screen
      // readers narrate the live region's text content.
      expect(live.textContent ?? "").toMatch(/okay/i);
    });
  });

  // -------------------------------------------------------------------
  // cfw-04if · Convoy E error-UX pattern mirrored from AccountSignIn.
  // aria-invalid + aria-describedby wire the inline error to whichever
  // input caused it; the error auto-clears on the next keystroke so the
  // red banner doesn't outlive the typo.
  // -------------------------------------------------------------------
  describe("error UX polish (cfw-04if mirrors Convoy E)", () => {
    it("wires aria-invalid + aria-describedby to all three inputs when error is shown", async () => {
      render(<SignUpForm />);
      fillForm("a@b.com", "password123", "different");
      fireEvent.click(screen.getByRole("button", { name: /create account/i }));
      const alert = await screen.findByRole("alert");
      expect(alert.id).toBeTruthy();

      const email = screen.getByLabelText(/^email$/i);
      const password = screen.getByLabelText(/^password$/i);
      const confirm = screen.getByLabelText(/confirm password/i);
      for (const input of [email, password, confirm]) {
        expect(input.getAttribute("aria-invalid")).toBe("true");
        // describedBy may include hint id + error id (space-separated)
        const describedBy = input.getAttribute("aria-describedby") ?? "";
        expect(describedBy.split(/\s+/)).toContain(alert.id);
      }
    });

    it("auto-clears the inline error when the user resumes editing", async () => {
      render(<SignUpForm />);
      fillForm("a@b.com", "password123", "different");
      fireEvent.click(screen.getByRole("button", { name: /create account/i }));
      await screen.findByRole("alert");
      // Resume editing — error should clear without waiting for resubmit.
      fireEvent.change(screen.getByLabelText(/confirm password/i), {
        target: { value: "password123" },
      });
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });
});
