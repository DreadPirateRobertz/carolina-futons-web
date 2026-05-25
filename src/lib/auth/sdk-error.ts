// cfw-ipr: classifier for Wix auth SDK throws so /api/auth/login and
// /api/auth/register can distinguish 4xx-class user-input errors (malformed
// email, malformed password) from upstream/runtime failures. Without this,
// a malformed email like "@@" makes Wix's client-side validation throw, the
// catch hits failWith502(), and we surface a 502 + Sentry event for what is
// really a user typo.
//
// Kept self-contained (no `@/lib/wix/errors` import) so the auth route tests
// that mock `@/lib/wix/errors` wholesale don't have to know about this
// classifier's internal shape predicate.

export type WixAuthInputErrorKind =
  | "invalidEmail"
  | "invalidPassword"
  | "invalidInput";

type WixSdkErrorShape = {
  code?: unknown;
  message?: unknown;
  details?: {
    applicationError?: { code?: unknown; description?: unknown };
  };
  response?: { status?: unknown };
};

// cfw-5kdt: Wix's SDK occasionally re-throws (TypeError-after-rethrow path
// documented under cfw-fpnu) and strips top-level `code`, `response`, and
// `details`, leaving only a message. These patterns recognise the user-typo
// signal in the surviving haystack so the route still routes to 422 + no-
// Sentry instead of bleeding to failWith502. The phrasing list is the union
// of Wix-observed copy + the SDK's English validation strings.
//
// Tightness vs cfw-fpnu's verification regex: we anchor on an INVALIDITY
// marker (invalid / malformed / not valid / format invalid) so unrelated
// mentions of "email" — e.g. "Failed to send email" — don't get pulled
// into the 422 bucket and mask a real outage.
const INVALID_EMAIL_MESSAGE_RE =
  /\b(?:invalid[\s_-]*email|malformed[\s_-]*email|email[\s_-]*(?:address)?\s*(?:is\s*)?(?:not\s*)?(?:a\s*)?valid(?:\s*email)?|not[\s_-]*a[\s_-]*valid[\s_-]*email|email[\s_-]*format[\s_-]*(?:is[\s_-]*)?invalid)\b/i;

const INVALID_PASSWORD_MESSAGE_RE =
  /\b(?:invalid[\s_-]*password|malformed[\s_-]*password|password[\s_-]*(?:is[\s_-]*)?invalid|password[\s_-]*(?:does(?:[\s_-]*not)?|must)[\s_-]*meet|password[\s_-]*too[\s_-]*(?:short|weak))\b/i;

// Verification phrases must lose to classifyEmailVerificationThrow even when
// they happen to contain 'email' — guard explicitly so a stray "verification
// required" message can't be miscategorised as an invalid-email typo.
const VERIFICATION_HINT_RE =
  /\b(?:verification[\s_-]*required|not[\s_-]*verified|verify[\s_-]*your[\s_-]*email)\b/i;

/**
 * Returns the validation kind when the thrown error looks like Wix client-side
 * input validation, or `null` for everything else (network, 5xx, programmer
 * bug). Matches the criteria from cfw-ipr + cfw-5kdt:
 *   - top-level `code` (or `details.applicationError.code`) of `invalidEmail`
 *     or `invalidPassword`
 *   - generic `response.status === 400` from Wix without a known code
 *   - **cfw-5kdt fallback**: message OR `details.applicationError.description`
 *     matches the invalid-email / invalid-password phrase patterns, AND the
 *     verification hint doesn't fire (those belong to cfw-fpnu's classifier).
 *
 * Routes should return 422 with a user-facing message + stable `code` in the
 * validation case and skip Sentry capture — these errors are user typos, not
 * actionable.
 */
export function classifyAuthInputError(
  err: unknown,
): WixAuthInputErrorKind | null {
  if (typeof err !== "object" || err === null) return null;
  const e = err as WixSdkErrorShape;
  const topCode = typeof e.code === "string" ? e.code : undefined;
  const appCode =
    typeof e.details?.applicationError?.code === "string"
      ? e.details.applicationError.code
      : undefined;
  const code = topCode ?? appCode;
  if (code === "invalidEmail") return "invalidEmail";
  if (code === "invalidPassword") return "invalidPassword";
  if (typeof e.response?.status === "number" && e.response.status === 400) {
    return "invalidInput";
  }

  // cfw-5kdt: message-only fallback for the SDK rethrow case where code +
  // response are gone. Build a haystack from message + applicationError
  // description (mirrors classifyEmailVerificationThrow's strategy).
  const message = typeof e.message === "string" ? e.message : "";
  const appDesc =
    typeof e.details?.applicationError?.description === "string"
      ? e.details.applicationError.description
      : "";
  const haystack = `${message} ${appDesc}`.trim();
  if (haystack) {
    // Verification wins outright — let cfw-fpnu's classifier handle those
    // and avoid stealing a recoverable user state into the typo bucket.
    if (VERIFICATION_HINT_RE.test(haystack)) return null;
    if (INVALID_EMAIL_MESSAGE_RE.test(haystack)) return "invalidEmail";
    if (INVALID_PASSWORD_MESSAGE_RE.test(haystack)) return "invalidPassword";
  }

  return null;
}

export const AUTH_INPUT_ERROR_MESSAGES: Record<WixAuthInputErrorKind, string> =
  {
    invalidEmail: "That email address is invalid.",
    invalidPassword: "That password is invalid.",
    invalidInput: "Please check your email and password.",
  };

// cfw-5kdt: stable snake_case codes parallel to the message map. Routes
// surface both in the 422 response — `error` stays the human string the
// existing UI renders verbatim, `code` is the machine-readable signal
// clients can branch on (e.g. focus the email field on invalid_email).
// Names match the bead spec literally: `invalid_email` / `invalid_password`
// / `invalid_input`.
export const AUTH_INPUT_ERROR_CODES: Record<WixAuthInputErrorKind, string> = {
  invalidEmail: "invalid_email",
  invalidPassword: "invalid_password",
  invalidInput: "invalid_input",
};

// cfw-fpnu: sibling to classifyAuthInputError for the unverified-account
// throw path. Wix's `client.auth.login` THROWS (rather than returning
// LoginState.FAILURE / LoginState.EMAIL_VERIFICATION_REQUIRED) for some
// unverified-account responses — the Wix SDK's own catch re-throws a
// TypeError when the underlying response lacks `details.applicationError`,
// stripping the original code. Before this classifier, the login route
// treated the throw as an upstream 5xx (failWith502 → 502 + Sentry noise)
// when it is actually a documented user state with a working recovery
// surface (the verify-email screen the SignUpForm already routes to).
//
// Detection is intentionally liberal across the shapes we have observed
// and the documented variants from the Wix identity SDK:
//   - top-level `code` (string) matching a known verification name
//   - `details.applicationError.code` matching the same
//   - error message OR `details.applicationError.description` containing
//     the verification signal (covers the TypeError-after-rethrow case
//     where the original code was lost)
//
// Trade-off: a false-positive routes the user to the recoverable
// "check your inbox" screen they can act on; a false-negative routes
// them to a 502 + Sentry noise (the bug). We choose the recoverable side.

/** Names Wix has used for the email-verification-required throw. */
const EMAIL_VERIFICATION_THROW_CODES = new Set<string>([
  "EMAIL_VERIFICATION_REQUIRED",
  "emailVerificationRequired",
  "EMAIL_NOT_VERIFIED",
  "emailNotVerified",
  "MEMBER_NOT_VERIFIED",
  "memberNotVerified",
  "VERIFICATION_REQUIRED",
  "verificationRequired",
]);

/**
 * Phrase fragments that surface in error messages / Wix application-error
 * descriptions for the unverified-account case. Matched case-insensitively
 * with a single `test()` against the joined haystack so the predicate
 * stays cheap to evaluate on the hot login-error path.
 */
const EMAIL_VERIFICATION_THROW_MESSAGE_RE =
  /\b(?:email[\s_-]*verification[\s_-]*required|not[\s_-]*verified|must[\s_-]*verify[\s_-]*email|verify[\s_-]*your[\s_-]*email|account[\s_-]*not[\s_-]*verified)\b/i;

type WixVerifyErrorShape = {
  code?: unknown;
  message?: unknown;
  details?: {
    applicationError?: {
      code?: unknown;
      description?: unknown;
    };
  };
};

/**
 * Detect whether a thrown error from `client.auth.login` represents the
 * email-verification-required case (cfw-fpnu). Used by the login route to
 * map the throw onto `{state: "email_verification_required"}` — the same
 * shape `LoginState.EMAIL_VERIFICATION_REQUIRED` produces on the
 * non-throwing path — so SignUpForm + AccountSignIn can route the user
 * to the verify-email screen instead of seeing a 502.
 *
 * @param err - The thrown value from `await client.auth.login(...)`.
 * @returns true if the throw should be classified as "needs verification".
 *   false for input-validation throws (handled by classifyAuthInputError),
 *   upstream 5xx, programmer bugs, primitives, and unknown shapes.
 */
export function classifyEmailVerificationThrow(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as WixVerifyErrorShape;

  const topCode = typeof e.code === "string" ? e.code : undefined;
  const appCode =
    typeof e.details?.applicationError?.code === "string"
      ? e.details.applicationError.code
      : undefined;
  const code = topCode ?? appCode;
  if (code && EMAIL_VERIFICATION_THROW_CODES.has(code)) return true;

  const message = typeof e.message === "string" ? e.message : "";
  const appDesc =
    typeof e.details?.applicationError?.description === "string"
      ? e.details.applicationError.description
      : "";
  const haystack = `${message} ${appDesc}`;
  if (haystack.trim() && EMAIL_VERIFICATION_THROW_MESSAGE_RE.test(haystack)) {
    return true;
  }

  return false;
}
