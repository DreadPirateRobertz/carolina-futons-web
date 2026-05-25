"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";

import { logError } from "@/lib/observability/log";

// cfw-04if — 3-tier password-strength scoring keyed off length + character
// class diversity. zxcvbn would land ~350 KB of dictionaries in the signup
// bundle for marginal accuracy gains over this heuristic, so we keep it
// in-tree. Pure + deterministic so the it.each in SignUpForm.test.tsx can
// pin the tier mapping. Returns `null` for empty input so the meter can
// stay hidden until the user has typed something.
type StrengthTier = "weak" | "okay" | "strong";
function computeStrengthTier(password: string): StrengthTier | null {
  if (password.length === 0) return null;
  if (password.length < 8) return "weak";
  const classes =
    (/[a-zA-Z]/.test(password) ? 1 : 0) +
    (/[0-9]/.test(password) ? 1 : 0) +
    (/[^a-zA-Z0-9]/.test(password) ? 1 : 0);
  // Single-class 8+ char passwords ("abcdefgh", "12345678") stay "weak":
  // the Wix min is met but the password is still trivially guessable.
  if (classes <= 1) return "weak";
  // Two unlock paths to "strong" — length OR diversity. Either signals
  // substantially more entropy than the "okay" baseline.
  if (password.length >= 12 || classes >= 3) return "strong";
  return "okay";
}

const TIER_LABEL: Record<StrengthTier, string> = {
  weak: "Weak",
  okay: "Okay",
  strong: "Strong",
};

// Three discrete bars per tier — colored from cf-cta to red-500 so the
// affordance reads in both light/dark themes without invented palette.
const TIER_FILLED: Record<StrengthTier, number> = {
  weak: 1,
  okay: 2,
  strong: 3,
};

const TIER_BAR_COLOR: Record<StrengthTier, string> = {
  weak: "bg-red-500",
  okay: "bg-amber-500",
  strong: "bg-emerald-600",
};

export function SignUpForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyPending, setVerifyPending] = useState(false);

  // cfw-04if — useId() so the strength hint, the meter live region, and
  // the inline error can be tethered to the inputs via aria-describedby
  // (Convoy E pattern, mirrored from AccountSignIn).
  const hintId = useId();
  const errorId = useId();

  const strengthTier = useMemo(() => computeStrengthTier(password), [password]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, callbackUrl: "/dashboard" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
        state?: string;
      };

      // Both `email_verification_required` and the legacy
      // `registered_sign_in_required` (cfw-aik) collapse onto the verify-email
      // screen — we never want to claim "Account created. Sign in to continue."
      // when subsequent sign-in will silently fail.
      if (
        data.state === "email_verification_required" ||
        data.state === "registered_sign_in_required"
      ) {
        // Welcome trigger fires on the verification branch too — most
        // production registrations land here (Wix's default is verify-
        // before-first-sign-in), not on the auto-verified happy path.
        // Pre-fix the welcome email never shipped for verified users.
        // Wix's own verification email and CF's welcome are distinct
        // surfaces (verification is a system-tooling email, welcome is
        // marketing) so double-send is intentional.
        try {
          void fetch("/api/email/trigger", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ type: "welcome", email }),
            keepalive: true,
          });
        } catch {
          // intentionally swallowed — trigger must never block UX
        }
        setVerifyPending(true);
        setLoading(false);
        return;
      }
      if (data.error) {
        setError(data.error);
        setLoading(false);
        return;
      }
      if (data.ok && typeof data.redirectTo === "string") {
        // Fire welcome email trigger — best-effort, must not block redirect.
        try {
          void fetch("/api/email/trigger", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ type: "welcome", email }),
            keepalive: true,
          });
        } catch {
          // intentionally swallowed — trigger must never block the redirect
        }
        window.location.href = data.redirectTo;
        return;
      }
      throw new Error("unexpected_response");
    } catch (err) {
      logError("SignUpForm", "register failed", err);
      setError("Sign-up failed. Please try again.");
      setLoading(false);
    }
  }

  if (verifyPending) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center px-4 py-16">
        <div className="w-full max-w-sm text-center">
          <h1 className="font-heading text-3xl font-bold tracking-tight text-cf-navy">
            Check your email
          </h1>
          <p className="mt-4 text-sm text-cf-charcoal/80">
            We sent a verification link to <strong>{email}</strong>. Click it to
            activate your account, then{" "}
            <Link href="/account" className="text-cf-cta hover:underline">
              sign in
            </Link>
            .
          </p>
          <button
            type="button"
            onClick={() => {
              // Clear the form so the next sign-up attempt isn't a
              // verbatim resubmit of the same payload that landed the
              // user on this verify-pending screen.
              setEmail("");
              setPassword("");
              setConfirm("");
              setError(null);
              setVerifyPending(false);
            }}
            className="mt-6 text-sm text-cf-cta hover:underline"
          >
            Back to sign up
          </button>
        </div>
      </main>
    );
  }

  // cfw-04if — aria-describedby chains. The password input always points
  // at the hint; when an error is visible every input points at the alert
  // as well so screen-readers narrate the error in the input's a11y tree
  // (Convoy E parity with AccountSignIn).
  const passwordDescribedBy = [hintId, error ? errorId : ""]
    .filter(Boolean)
    .join(" ");
  const otherDescribedBy = error ? errorId : undefined;

  return (
    <main className="flex min-h-[60vh] items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-cf-navy">
          Create an account
        </h1>
        <p className="mt-3 text-sm text-cf-charcoal/80">
          Save your wishlist, track orders, and manage preferences.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate aria-label="Create your Carolina Futons account">
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-cf-charcoal"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                // Convoy E auto-clear — stale error vanishes the moment
                // the user starts correcting input, no resubmit needed.
                if (error) setError(null);
              }}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={otherDescribedBy}
              className="mt-1 block w-full rounded-md border border-cf-charcoal/20 bg-white px-3 py-2 text-sm text-cf-espresso placeholder-cf-charcoal/40 shadow-sm transition-[border-color,box-shadow] duration-150 focus:border-cf-cta focus:outline-none focus:ring-2 focus:ring-cf-cta/60 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/40 dark:bg-cf-cream dark:text-cf-ink dark:placeholder-cf-muted"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-cf-charcoal"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={passwordDescribedBy}
              className="mt-1 block w-full rounded-md border border-cf-charcoal/20 bg-white px-3 py-2 text-sm text-cf-espresso placeholder-cf-charcoal/40 shadow-sm transition-[border-color,box-shadow] duration-150 focus:border-cf-cta focus:outline-none focus:ring-2 focus:ring-cf-cta/60 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/40 dark:bg-cf-cream dark:text-cf-ink dark:placeholder-cf-muted"
              placeholder="8+ characters"
            />
            {/* cfw-04if — static hint (always rendered) wired via
                aria-describedby above. Copy is the canonical spec from
                the bead so users know what the meter counts toward. */}
            <p
              id={hintId}
              className="mt-1 text-xs text-cf-charcoal/70 dark:text-cf-charcoal"
            >
              Use 8+ characters with a mix of letters and numbers.
            </p>
            {/* cfw-04if — strength meter. Three discrete bars + label.
                Only renders once the user has typed something; before
                that the row would be noise. The aria-live region sits
                outside the conditional so screen-readers can observe it
                from the first keystroke (region must exist at mount for
                live mutations to be announced reliably). */}
            <div
              data-testid="password-strength-live"
              role="status"
              aria-live="polite"
              className="sr-only"
            >
              {strengthTier
                ? `Password strength: ${TIER_LABEL[strengthTier]}`
                : ""}
            </div>
            {strengthTier && (
              <div
                data-testid="password-strength-meter"
                data-tier={strengthTier}
                className="mt-2 flex items-center gap-2"
                // aria-hidden because the live region above already
                // narrates the tier to assistive tech — exposing the
                // visual bars too would be duplicate noise.
                aria-hidden="true"
              >
                <div className="flex flex-1 gap-1">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className={`h-1 flex-1 rounded-full transition-colors duration-150 ${
                        i < TIER_FILLED[strengthTier]
                          ? TIER_BAR_COLOR[strengthTier]
                          : "bg-cf-charcoal/15"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs font-medium text-cf-charcoal/80 dark:text-cf-charcoal">
                  {TIER_LABEL[strengthTier]}
                </span>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-sm font-medium text-cf-charcoal"
            >
              Confirm password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                if (error) setError(null);
              }}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={otherDescribedBy}
              className="mt-1 block w-full rounded-md border border-cf-charcoal/20 bg-white px-3 py-2 text-sm text-cf-espresso placeholder-cf-charcoal/40 shadow-sm transition-[border-color,box-shadow] duration-150 focus:border-cf-cta focus:outline-none focus:ring-2 focus:ring-cf-cta/60 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/40 dark:bg-cf-cream dark:text-cf-ink dark:placeholder-cf-muted"
              placeholder="••••••••"
            />
          </div>

          {error && (
            // cfw-04if — Convoy E motion-safe fade+slide-in. role="alert"
            // announces immediately on mount; the id wires to each input's
            // aria-describedby so the inline error reads as describing the
            // input that caused it.
            <p
              id={errorId}
              role="alert"
              data-testid="signup-error"
              className="text-sm text-red-600 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-150"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full h-12 items-center justify-center rounded-md bg-cf-cta px-6 text-sm font-medium text-white shadow-sm transition-colors hover:bg-cf-cta/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-cf-charcoal/60">
          Already have an account?{" "}
          <Link href="/account" className="text-cf-cta hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
