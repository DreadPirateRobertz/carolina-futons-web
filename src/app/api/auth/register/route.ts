import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { LoginState, type Tokens } from "@wix/sdk";

import { logError } from "@/lib/observability/log";
import { getWixClientWithTokens } from "@/lib/wix-client";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  serializeSessionTokens,
  safeCallbackUrl,
} from "@/lib/auth/session";
import { logWixFailure } from "@/lib/wix/errors";
import { buildAuthDiag, diagAuthorized } from "@/lib/auth/diag";
import {
  AUTH_INPUT_ERROR_CODES,
  AUTH_INPUT_ERROR_MESSAGES,
  classifyAuthInputError,
} from "@/lib/auth/sdk-error";
import { callVelo, VeloRpcError } from "@/lib/wix/velo-client";

export const dynamic = "force-dynamic";
// cfw-fpnu (root cause, godfrey Vercel-log diag): pin Node.js runtime.
// Same fix as the sibling /api/auth/login route — the Wix SDK touches
// `window` during auth flows, which is undefined on the Edge runtime
// and causes the SDK to re-throw a TypeError from inside its own catch
// (OAuthStrategy.js:309 stripping the original error code). Node's
// runtime polyfills the browser globals so all paths (success +
// EMAIL_VERIFICATION_REQUIRED + the existing FAILURE-with-errorCode
// fallback for unverified) work as documented.
export const runtime = "nodejs";

type WixClient = ReturnType<typeof getWixClientWithTokens>;

// cfw-hb3: deployed cfw register fails on Vercel runtime where local works.
// Same env-gated diag pattern as /api/auth/login.
function failWith502(req: NextRequest, err: unknown, userMessage: string) {
  const diag = buildAuthDiag(err);
  const body: Record<string, unknown> = { error: userMessage };
  if (diagAuthorized(req)) body.diag = diag;
  return NextResponse.json(body, { status: 502 });
}

// cfw-fpnu finish + cfw-75e: server-side welcome-email trigger.
//
// Pre-fix the welcome email fired client-side from SignUpForm.tsx ONLY
// in the `data.ok && redirectTo` branch (immediate-sign-in success). The
// `email_verification_required` branch — the common path when Wix has
// email verification enabled for the site — never fired the welcome
// trigger, so verified-later users never got the welcome email. That's
// cfw-75e (blaidd's qa-tour-account-flow-live-2026-05-22.md callout).
//
// Firing it server-side from the register route closes that gap and
// runs alongside the cfw-fpnu finish change below — no client coupling.
// Errors are swallowed by design: the welcome trigger MUST NOT block
// the primary register response (matches the /api/email/trigger
// route's "Non-fatal — email triggers must not block the primary
// user flow" contract).
async function fireWelcomeTriggerBestEffort(email: string): Promise<void> {
  // Same fixture-mode skip as /api/email/trigger — there is no Velo
  // backend in fixture mode to call.
  if (process.env.NEXT_PUBLIC_USE_FIXTURE_PRODUCTS === "1") return;
  try {
    await callVelo({
      method: "queueWelcomeEmail",
      args: [{ type: "welcome", email }],
    });
  } catch (err) {
    if (err instanceof VeloRpcError) {
      logError(
        "auth/register",
        "Velo queueWelcomeEmail failed (non-fatal)",
        err,
        { status: err.status, body: err.body },
      );
    } else {
      logError(
        "auth/register",
        "queueWelcomeEmail unexpected error (non-fatal)",
        err,
      );
    }
  }
}

/**
 * Build the verify-required JSON response AND fire the welcome trigger
 * in the same step. Used by every code path that returns
 * `{state: "email_verification_required"}` so cfw-75e cannot regress
 * via a future branch that forgets the trigger.
 *
 * The trigger fire-and-forgets in the background — we do NOT await it
 * before returning so the user-visible response stays on the fast path.
 */
function respondWithVerifyRequired(email: string): NextResponse {
  void fireWelcomeTriggerBestEffort(email);
  return NextResponse.json(
    { state: "email_verification_required" },
    { status: 200 },
  );
}

// After a successful register, Wix returns a one-time `sessionToken` that we
// exchange for member tokens. That exchange occasionally fails for transient
// reasons even when the member row is fully created. Falling back to a regular
// `login(email, password)` recovers the session in those cases instead of
// stranding the user on a "Account created — please sign in" screen where the
// subsequent sign-in also silently fails (cfw-aik).
async function exchangeOrLoginFallback(
  client: WixClient,
  sessionToken: string,
  email: string,
  password: string,
): Promise<
  | { tokens: Tokens }
  | { state: "email_verification_required" }
  | { error: string; status: number; loggedErr: unknown }
> {
  try {
    const tokens = await client.auth.getMemberTokensForDirectLogin(sessionToken);
    return { tokens };
  } catch {
    // cfw-fpnu finish (godfrey Vercel-log diag 2026-05-23):
    // getMemberTokensForDirectLogin throwing here is the expected
    // verify-required-disguised-as-SUCCESS path — Wix's registerV2
    // sometimes returns LoginState.SUCCESS with a sessionToken that
    // does NOT exchange because email verification is still pending.
    // That's a documented user state, not an outage — exactly the
    // same shape as cfw-ipr's "user typos are not 502s" decision.
    //
    // Previously this fired logWixFailure → Sentry capture + exit-128
    // noise on every successful sign-up against a verification-enabled
    // site (i.e. ~every register). Removing the capture eliminates the
    // noise. The login fallback below still differentiates the rare
    // real-outage case (login also throws) from the routine verify-
    // required case (login returns FAILURE/EMAIL_VERIFICATION_REQUIRED).
  }

  let loginState;
  try {
    loginState = await client.auth.login({ email, password });
  } catch (err) {
    // This catch is the REAL upstream-failure path — login throwing
    // means something Wix-side is broken, not the verify-required
    // case (which returns FAILURE state without throwing on Node
    // runtime per cfw-fpnu #976.2). Keep the Sentry capture here so
    // genuine outages still alert.
    await logWixFailure("auth/register", "login fallback threw", err);
    return {
      error:
        "Sign-up succeeded, but signing you in failed. Please check your email for a verification link, then sign in.",
      status: 502,
      loggedErr: err,
    };
  }

  if (loginState.loginState === LoginState.SUCCESS) {
    try {
      const tokens = await client.auth.getMemberTokensForDirectLogin(
        (loginState as { data: { sessionToken: string } }).data.sessionToken,
      );
      return { tokens };
    } catch {
      // Same verify-required-disguised-as-SUCCESS path as above —
      // suppress Sentry capture (cfw-fpnu finish).
      return { state: "email_verification_required" };
    }
  }

  if (loginState.loginState === LoginState.EMAIL_VERIFICATION_REQUIRED) {
    return { state: "email_verification_required" };
  }

  // Wix returns LoginState.FAILURE with a generic `invalidPassword` errorCode
  // for unverified accounts (to prevent enumeration). The most actionable
  // message we can surface is "check your email" — better than the legacy
  // "Account created. Sign in to continue." which led the user into another
  // dead end. cfw-aik repro path lands here.
  logError(
    "auth/register",
    "login fallback returned non-success state",
    loginState.loginState,
  );
  return { state: "email_verification_required" };
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
    callbackUrl?: string;
  };

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const callbackUrl = safeCallbackUrl(body.callbackUrl);

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 },
    );
  }

  const client = getWixClientWithTokens();

  let state;
  try {
    state = await client.auth.register({ email, password });
  } catch (err) {
    // cfw-ipr + cfw-5kdt: classify malformed-input throws (invalidEmail/
    // invalidPassword or generic 400) as 422 user-input errors instead of
    // 502 + Sentry noise. Body carries both `error` (human string the
    // existing UI renders verbatim) and `code` (snake_case stable signal
    // for clients that branch). Sibling fix lives in /api/auth/login.
    const kind = classifyAuthInputError(err);
    if (kind) {
      return NextResponse.json(
        {
          error: AUTH_INPUT_ERROR_MESSAGES[kind],
          code: AUTH_INPUT_ERROR_CODES[kind],
        },
        { status: 422 },
      );
    }
    await logWixFailure("auth/register", "client.auth.register", err);
    return failWith502(req, err, "Sign-up failed. Please try again.");
  }

  if (state.loginState === LoginState.SUCCESS) {
    const result = await exchangeOrLoginFallback(
      client,
      (state as { data: { sessionToken: string } }).data.sessionToken,
      email,
      password,
    );

    if ("tokens" in result) {
      const jar = await cookies();
      jar.set(SESSION_COOKIE_NAME, serializeSessionTokens(result.tokens), {
        ...SESSION_COOKIE_OPTIONS,
        maxAge: 4 * 60 * 60,
      });
      return NextResponse.json({ ok: true, redirectTo: callbackUrl });
    }

    if ("state" in result) {
      // cfw-fpnu finish + cfw-75e: fire the welcome trigger on the
      // verify-required branch — the server-side fire is independent of
      // the SignUpForm client-side trigger (which only fires on the
      // direct-sign-in success branch). See respondWithVerifyRequired
      // for the contract.
      return respondWithVerifyRequired(email);
    }

    return failWith502(req, result.loggedErr, result.error);
  }

  if (state.loginState === LoginState.EMAIL_VERIFICATION_REQUIRED) {
    // cfw-fpnu finish + cfw-75e: same verify-required handling for the
    // direct EMAIL_VERIFICATION_REQUIRED branch (Wix returned the state
    // explicitly without the SUCCESS-token round-trip).
    return respondWithVerifyRequired(email);
  }

  if (state.loginState === LoginState.OWNER_APPROVAL_REQUIRED) {
    return NextResponse.json(
      {
        error:
          "Your account is awaiting approval. We'll email you when it's ready.",
      },
      { status: 403 },
    );
  }

  if (state.loginState === LoginState.FAILURE) {
    const code = (state as { errorCode?: string }).errorCode ?? "";
    if (code === "emailAlreadyExists") {
      return NextResponse.json(
        { error: "An account with that email already exists." },
        { status: 409 },
      );
    }
    if (code === "invalidEmail") {
      return NextResponse.json(
        { error: "That email address is invalid." },
        { status: 422 },
      );
    }
    return NextResponse.json(
      { error: "Sign-up failed. Please try again." },
      { status: 400 },
    );
  }

  return NextResponse.json(
    { error: "Sign-up failed. Please try again." },
    { status: 400 },
  );
}
