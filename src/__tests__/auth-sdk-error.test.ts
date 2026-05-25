import { describe, it, expect } from "vitest";
import {
  AUTH_INPUT_ERROR_MESSAGES,
  classifyAuthInputError,
  classifyEmailVerificationThrow,
} from "@/lib/auth/sdk-error";

describe("classifyAuthInputError (cfw-ipr)", () => {
  it("classifies a thrown invalidEmail as 'invalidEmail'", () => {
    const err = Object.assign(new Error("bad email"), { code: "invalidEmail" });
    expect(classifyAuthInputError(err)).toBe("invalidEmail");
  });

  it("classifies a thrown invalidPassword as 'invalidPassword'", () => {
    const err = Object.assign(new Error("bad password"), {
      code: "invalidPassword",
    });
    expect(classifyAuthInputError(err)).toBe("invalidPassword");
  });

  it("falls back to details.applicationError.code when top-level code is absent", () => {
    const err = {
      message: "x",
      details: { applicationError: { code: "invalidEmail" } },
    };
    expect(classifyAuthInputError(err)).toBe("invalidEmail");
  });

  it("classifies a generic 400 from Wix without a known code as 'invalidInput'", () => {
    expect(classifyAuthInputError({ response: { status: 400 } })).toBe(
      "invalidInput",
    );
  });

  it("returns null for non-Wix errors (plain Error)", () => {
    expect(classifyAuthInputError(new Error("network error"))).toBe(null);
  });

  it("returns null for upstream 5xx errors (Wix-shaped but not validation)", () => {
    expect(classifyAuthInputError({ response: { status: 502 } })).toBe(null);
  });

  it("returns null for non-validation Wix codes (e.g. RATE_LIMIT)", () => {
    const err = Object.assign(new Error("rate limited"), {
      code: "RATE_LIMIT",
    });
    expect(classifyAuthInputError(err)).toBe(null);
  });

  it("returns null for null / undefined / primitives", () => {
    expect(classifyAuthInputError(null)).toBe(null);
    expect(classifyAuthInputError(undefined)).toBe(null);
    expect(classifyAuthInputError("string")).toBe(null);
    expect(classifyAuthInputError(42)).toBe(null);
  });

  it("exposes user-facing copy for each kind", () => {
    expect(AUTH_INPUT_ERROR_MESSAGES.invalidEmail).toMatch(/email/i);
    expect(AUTH_INPUT_ERROR_MESSAGES.invalidPassword).toMatch(/password/i);
    expect(AUTH_INPUT_ERROR_MESSAGES.invalidInput).toMatch(/email|password/i);
  });

  // cfw-5kdt: production hit a malformed-email sign-in (`@@`) that surfaced
  // as a 502 because Wix's SDK re-threw a Error whose `code` and
  // `response.status` had been stripped — only the message survived (the
  // TypeError-after-rethrow pattern the cfw-fpnu sibling already defends
  // against for the verification-required path). Mirror that defense here
  // so user typos stay on the 422 + no-Sentry path instead of polluting
  // 502-rate alerts and dead-ending the user with a generic failure.
  describe("classifyAuthInputError — message-only fallbacks (cfw-5kdt)", () => {
    it("classifies a message-only 'Invalid email' throw as 'invalidEmail'", () => {
      // The SDK rethrow strips top-level code, response, and details.
      // Only the human-readable message remains.
      expect(
        classifyAuthInputError(new Error("Invalid email address")),
      ).toBe("invalidEmail");
    });

    it("classifies a message-only 'email is not valid' throw as 'invalidEmail'", () => {
      expect(
        classifyAuthInputError(new Error("The email is not a valid email")),
      ).toBe("invalidEmail");
    });

    it("classifies a message-only 'malformed email' throw as 'invalidEmail'", () => {
      expect(
        classifyAuthInputError(new Error("Malformed email format")),
      ).toBe("invalidEmail");
    });

    it("classifies a message-only 'Invalid password' throw as 'invalidPassword'", () => {
      expect(
        classifyAuthInputError(new Error("Invalid password supplied")),
      ).toBe("invalidPassword");
    });

    it("classifies via details.applicationError.description for invalid email", () => {
      const err = {
        message: "x",
        details: {
          applicationError: { description: "Invalid email address" },
        },
      };
      expect(classifyAuthInputError(err)).toBe("invalidEmail");
    });

    it("does NOT classify a generic 'verification required' message as invalid email", () => {
      // Disjointness against cfw-fpnu: messages that name verification go to
      // classifyEmailVerificationThrow, not here. A message of "Email
      // verification required" contains 'email' but must NOT be treated as
      // an invalid-email throw.
      expect(
        classifyAuthInputError(
          new Error("Email verification required for this account"),
        ),
      ).toBe(null);
    });

    it("does NOT classify a plain 'network error' message", () => {
      expect(classifyAuthInputError(new Error("network timeout"))).toBe(null);
    });

    it("does NOT classify when message merely mentions email without an invalidity signal", () => {
      // The message-regex needs to be tight enough that random mentions of
      // 'email' don't bleed real upstream failures into the 422 + no-Sentry
      // bucket. "Failed to send email" should still 502 with Sentry capture.
      expect(
        classifyAuthInputError(new Error("Failed to send email confirmation")),
      ).toBe(null);
    });
  });
});

// cfw-fpnu: sibling classifier for the unverified-account throw path.
// Wix's client.auth.login throws (rather than returns LoginState.FAILURE)
// when the underlying error response doesn't fit the
// `{details: {applicationError: {code}}}` shape — including the
// enumeration-prevention case for accounts that signed up but never
// confirmed their email. The login route was treating that throw as an
// upstream 5xx (failWith502 → Sentry noise + customer dead-end) when it
// is actually a documented user state with a working recovery surface
// (the verify-email screen the SignUpForm already routes to).
//
// Returning true here causes the login route to respond with the same
// `{state: "email_verification_required"}` body that LoginState.EMAIL_
// VERIFICATION_REQUIRED produces — matching the contract the
// AccountSignIn / SignUpForm clients already consume.
//
// Detection is intentionally liberal: false-positives route the user to
// "check your inbox" which is a recoverable dead-end ("I never got a
// link → resend"); false-negatives route them to a 502 + Sentry noise
// which is the bug we are fixing. We prefer the recoverable side.
describe("classifyEmailVerificationThrow (cfw-fpnu)", () => {
  it("returns true when top-level code is EMAIL_VERIFICATION_REQUIRED", () => {
    const err = Object.assign(new Error("verification required"), {
      code: "EMAIL_VERIFICATION_REQUIRED",
    });
    expect(classifyEmailVerificationThrow(err)).toBe(true);
  });

  it("returns true when top-level code is the camelCase variant", () => {
    const err = Object.assign(new Error("x"), {
      code: "emailVerificationRequired",
    });
    expect(classifyEmailVerificationThrow(err)).toBe(true);
  });

  it("returns true when top-level code is emailNotVerified", () => {
    const err = Object.assign(new Error("x"), { code: "emailNotVerified" });
    expect(classifyEmailVerificationThrow(err)).toBe(true);
  });

  it("returns true when details.applicationError.code names verification", () => {
    const err = {
      message: "x",
      details: { applicationError: { code: "EMAIL_VERIFICATION_REQUIRED" } },
    };
    expect(classifyEmailVerificationThrow(err)).toBe(true);
  });

  it("returns true when the error message contains 'email verification'", () => {
    // Defensive fallback: the Wix SDK's own catch re-throws a TypeError
    // when the response shape lacks details.applicationError, losing the
    // original code. The message may still carry the verification signal.
    expect(
      classifyEmailVerificationThrow(
        new Error("Email verification required for this account"),
      ),
    ).toBe(true);
  });

  it("returns true when applicationError.description carries the signal", () => {
    const err = {
      message: "unexpected",
      details: {
        applicationError: {
          description: "Member must verify email before signing in",
        },
      },
    };
    expect(classifyEmailVerificationThrow(err)).toBe(true);
  });

  it("returns false for input-validation throws (those are 422, not verify)", () => {
    expect(
      classifyEmailVerificationThrow(
        Object.assign(new Error("invalid"), { code: "invalidEmail" }),
      ),
    ).toBe(false);
    expect(
      classifyEmailVerificationThrow(
        Object.assign(new Error("invalid"), { code: "invalidPassword" }),
      ),
    ).toBe(false);
  });

  it("returns false for upstream 5xx (real Wix outages stay as 502)", () => {
    expect(
      classifyEmailVerificationThrow({ response: { status: 502 } }),
    ).toBe(false);
  });

  it("returns false for a plain network error with no verification signal", () => {
    expect(classifyEmailVerificationThrow(new Error("network timeout"))).toBe(
      false,
    );
  });

  it("returns false for null / undefined / primitives", () => {
    expect(classifyEmailVerificationThrow(null)).toBe(false);
    expect(classifyEmailVerificationThrow(undefined)).toBe(false);
    expect(classifyEmailVerificationThrow("verification required")).toBe(false);
    expect(classifyEmailVerificationThrow(42)).toBe(false);
  });

  it("classifyAuthInputError and classifyEmailVerificationThrow are disjoint", () => {
    // Same error must not classify as both — the login route checks input
    // errors first, then verification. Mutual exclusivity keeps that flow
    // unambiguous and prevents a future caller from accidentally
    // routing the same error to two paths.
    const inputErr = Object.assign(new Error("x"), { code: "invalidEmail" });
    expect(classifyAuthInputError(inputErr)).not.toBeNull();
    expect(classifyEmailVerificationThrow(inputErr)).toBe(false);

    const verifyErr = Object.assign(new Error("x"), {
      code: "EMAIL_VERIFICATION_REQUIRED",
    });
    expect(classifyAuthInputError(verifyErr)).toBeNull();
    expect(classifyEmailVerificationThrow(verifyErr)).toBe(true);
  });
});
