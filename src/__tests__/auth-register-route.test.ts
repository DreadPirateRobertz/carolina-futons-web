import { describe, it, expect, vi, beforeEach } from "vitest";
import { LoginState } from "@wix/sdk";

// ---------------------------------------------------------------------------
// Hoisted mocks
// ---------------------------------------------------------------------------
const {
  mockRegister,
  mockLogin,
  mockGetMemberTokensForDirectLogin,
  mockCookiesSet,
} = vi.hoisted(() => {
  const mockRegister = vi.fn();
  const mockLogin = vi.fn();
  const mockGetMemberTokensForDirectLogin = vi.fn();
  const mockCookiesSet = vi.fn();
  return {
    mockRegister,
    mockLogin,
    mockGetMemberTokensForDirectLogin,
    mockCookiesSet,
  };
});

vi.mock("@/lib/wix-client", () => ({
  getWixClientWithTokens: () => ({
    auth: {
      register: mockRegister,
      login: mockLogin,
      getMemberTokensForDirectLogin: mockGetMemberTokensForDirectLogin,
    },
  }),
}));

vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      set: mockCookiesSet,
    }),
}));

const mockLogWixFailure = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/wix/errors", () => ({
  logWixFailure: (...args: unknown[]) => mockLogWixFailure(...args),
}));

// cfw-fpnu finish + cfw-75e: the register route now fires the welcome
// email trigger via callVelo on the verify-required branch. Mock it so
// the unit tests don't reach the live Velo backend and so we can pin
// that the trigger fires (or doesn't, per branch) by call count.
const mockCallVelo = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/wix/velo-client", () => ({
  callVelo: (...args: unknown[]) => mockCallVelo(...args),
  VeloRpcError: class VeloRpcError extends Error {
    constructor(public method: string, public status: number, public body: string) {
      super(`velo ${method} failed: HTTP ${status}`);
      this.name = "VeloRpcError";
    }
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function callRegister(
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
) {
  const { POST } = await import("@/app/api/auth/register/route");
  const req = new Request("http://localhost/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  return POST(req as Parameters<typeof POST>[0]);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe("POST /api/auth/register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 400 when email is missing", async () => {
    const res = await callRegister({ password: "password123" });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/required/i);
  });

  it("returns 400 when password is missing", async () => {
    const res = await callRegister({ email: "a@b.com" });
    expect(res.status).toBe(400);
  });

  it("returns 400 when body is not JSON", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const req = new Request("http://localhost/api/auth/register", {
      method: "POST",
      body: "not-json",
    });
    const res = await POST(req as Parameters<typeof POST>[0]);
    expect(res.status).toBe(400);
  });

  it("sets session cookie and returns ok+redirectTo on SUCCESS", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-123" },
    });
    mockGetMemberTokensForDirectLogin.mockResolvedValueOnce({
      accessToken: { value: "acc", expiresAt: 0 },
      refreshToken: { value: "ref", role: 0 },
    });

    const res = await callRegister({
      email: "new@example.com",
      password: "password123",
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.redirectTo).toBe("/dashboard");
    expect(mockCookiesSet).toHaveBeenCalledOnce();
  });

  it("uses callbackUrl when provided and safe", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-abc" },
    });
    mockGetMemberTokensForDirectLogin.mockResolvedValueOnce({
      accessToken: { value: "acc", expiresAt: 0 },
      refreshToken: { value: "ref", role: 0 },
    });

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
      callbackUrl: "/wishlist",
    });
    const data = await res.json();
    expect(data.redirectTo).toBe("/wishlist");
  });

  it("sanitises external callbackUrl to /dashboard", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-abc" },
    });
    mockGetMemberTokensForDirectLogin.mockResolvedValueOnce({
      accessToken: { value: "acc", expiresAt: 0 },
      refreshToken: { value: "ref", role: 0 },
    });

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
      callbackUrl: "//evil.com/steal",
    });
    const data = await res.json();
    expect(data.redirectTo).toBe("/dashboard");
  });

  it("returns email_verification_required state on EMAIL_VERIFICATION_REQUIRED", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.EMAIL_VERIFICATION_REQUIRED,
    });

    const res = await callRegister({
      email: "verify@example.com",
      password: "password123",
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.state).toBe("email_verification_required");
    expect(mockCookiesSet).not.toHaveBeenCalled();
  });

  it("returns 403 on OWNER_APPROVAL_REQUIRED", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.OWNER_APPROVAL_REQUIRED,
    });

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
    });
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error).toMatch(/approval/i);
  });

  it("returns 409 with emailAlreadyExists message on duplicate email", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.FAILURE,
      errorCode: "emailAlreadyExists",
    });

    const res = await callRegister({
      email: "dup@example.com",
      password: "password123",
    });
    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.error).toMatch(/already exists/i);
  });

  it("returns 422 with invalidEmail message on bad email format", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.FAILURE,
      errorCode: "invalidEmail",
    });

    const res = await callRegister({
      email: "notanemail",
      password: "password123",
    });
    expect(res.status).toBe(422);
    const data = await res.json();
    expect(data.error).toMatch(/invalid/i);
  });

  it("returns 400 with generic message on unknown FAILURE error code", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.FAILURE,
      errorCode: "missingCaptchaToken",
    });

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toMatch(/please try again/i);
  });

  it("sanitises absolute http:// callbackUrl to /dashboard", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-abc" },
    });
    mockGetMemberTokensForDirectLogin.mockResolvedValueOnce({
      accessToken: { value: "acc", expiresAt: 0 },
      refreshToken: { value: "ref", role: 0 },
    });

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
      callbackUrl: "http://evil.com/steal",
    });
    const data = await res.json();
    expect(data.redirectTo).toBe("/dashboard");
  });

  // cfw-ipr: malformed-input throws on /api/auth/register get classified as
  // 422 instead of bleeding through to the 502 + Sentry path.
  describe("cfw-ipr 422 input-validation throws", () => {
    it("returns 422 + email message when register throws code=invalidEmail (no Sentry)", async () => {
      mockRegister.mockRejectedValueOnce(
        Object.assign(new Error("invalid email"), { code: "invalidEmail" }),
      );

      const res = await callRegister({
        email: "@@",
        password: "password123",
      });
      const data = await res.json();

      expect(res.status).toBe(422);
      expect(data.error).toMatch(/email/i);
      expect(data.error).toMatch(/invalid/i);
      expect(mockLogWixFailure).not.toHaveBeenCalled();
      expect(mockCookiesSet).not.toHaveBeenCalled();
    });

    it("returns 422 + password message when register throws code=invalidPassword (no Sentry)", async () => {
      mockRegister.mockRejectedValueOnce(
        Object.assign(new Error("invalid password"), {
          code: "invalidPassword",
        }),
      );

      const res = await callRegister({
        email: "a@b.com",
        password: "x",
      });
      const data = await res.json();

      expect(res.status).toBe(422);
      expect(data.error).toMatch(/password/i);
      expect(mockLogWixFailure).not.toHaveBeenCalled();
    });

    it("returns 422 + generic message on response.status=400 without known code (no Sentry)", async () => {
      mockRegister.mockRejectedValueOnce({ response: { status: 400 } });

      const res = await callRegister({
        email: "a@b.com",
        password: "password123",
      });
      const data = await res.json();

      expect(res.status).toBe(422);
      expect(data.error).toMatch(/email|password/i);
      expect(mockLogWixFailure).not.toHaveBeenCalled();
    });

    it("does NOT classify upstream 5xx as validation (still 502 + Sentry)", async () => {
      mockRegister.mockRejectedValueOnce({ response: { status: 502 } });

      const res = await callRegister({
        email: "a@b.com",
        password: "password123",
      });

      expect(res.status).toBe(502);
      expect(mockLogWixFailure).toHaveBeenCalledTimes(1);
    });
  });

  it("returns 502 when client.auth.register throws", async () => {
    mockRegister.mockRejectedValueOnce(new Error("network error"));

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
    });
    expect(res.status).toBe(502);
    expect(mockLogWixFailure).toHaveBeenCalledWith(
      "auth/register",
      expect.any(String),
      expect.any(Error),
    );
  });

  // cfw-hb3: env-gated diag block.
  describe("cfw-hb3 diag response (gated by WIX_AUTH_DEBUG_TOKEN)", () => {
    it("does NOT include diag when token is unset", async () => {
      vi.stubEnv("WIX_AUTH_DEBUG_TOKEN", "");
      mockRegister.mockRejectedValueOnce(new Error("vercel-runtime-boom"));

      const res = await callRegister(
        { email: "a@b.com", password: "password123" },
        { "x-debug-token": "anything" },
      );
      const body = (await res.json()) as { error: string; diag?: unknown };
      expect(res.status).toBe(502);
      expect(body.diag).toBeUndefined();
    });

    it("includes diag.err.message when token matches", async () => {
      vi.stubEnv("WIX_AUTH_DEBUG_TOKEN", "secret");
      vi.stubEnv("WIX_CLIENT_ID_HEADLESS", "abcd-1234-efgh-5678");
      mockRegister.mockRejectedValueOnce(new Error("vercel-runtime-boom"));

      const res = await callRegister(
        { email: "a@b.com", password: "password123" },
        { "x-debug-token": "secret" },
      );
      const body = (await res.json()) as {
        diag: {
          err: { message: string };
          env: { length: number; prefix4: string };
        };
      };
      expect(res.status).toBe(502);
      expect(body.diag.err.message).toBe("vercel-runtime-boom");
      expect(body.diag.env.length).toBe("abcd-1234-efgh-5678".length);
      expect(body.diag.env.prefix4).toBe("abcd");
    });

    it("includes diag on the login-fallback-throws 502 path", async () => {
      vi.stubEnv("WIX_AUTH_DEBUG_TOKEN", "secret");
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.SUCCESS,
        data: { sessionToken: "tok-register" },
      });
      mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
        new Error("first exchange failed"),
      );
      mockLogin.mockRejectedValueOnce(new Error("login-fallback-network-boom"));

      const res = await callRegister(
        { email: "a@b.com", password: "password123" },
        { "x-debug-token": "secret" },
      );
      const body = (await res.json()) as {
        error: string;
        diag: { err: { message: string } };
      };
      expect(res.status).toBe(502);
      expect(body.error).toMatch(/verification link/i);
      expect(body.diag.err.message).toBe("login-fallback-network-boom");
    });
  });

  // cfw-aik: when post-register token exchange fails, fall back to login()
  // with the same credentials and complete the session there.
  it("falls back to login() when getMemberTokensForDirectLogin throws and login SUCCEEDs", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-register" },
    });
    mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
      new Error("token exchange failed"),
    );
    mockLogin.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-login" },
    });
    mockGetMemberTokensForDirectLogin.mockResolvedValueOnce({
      accessToken: { value: "acc", expiresAt: 0 },
      refreshToken: { value: "ref", role: 0 },
    });
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.redirectTo).toBe("/dashboard");
    expect(mockCookiesSet).toHaveBeenCalledOnce();
    expect(mockLogin).toHaveBeenCalledWith({
      email: "a@b.com",
      password: "password123",
    });
    expect(mockGetMemberTokensForDirectLogin).toHaveBeenNthCalledWith(
      2,
      "tok-login",
    );
    consoleSpy.mockRestore();
  });

  it("returns email_verification_required when login fallback returns EMAIL_VERIFICATION_REQUIRED", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-register" },
    });
    mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
      new Error("token exchange failed"),
    );
    mockLogin.mockResolvedValueOnce({
      loginState: LoginState.EMAIL_VERIFICATION_REQUIRED,
    });
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.state).toBe("email_verification_required");
    expect(mockCookiesSet).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("returns email_verification_required when login fallback returns FAILURE (most likely unverified email)", async () => {
    // cfw-aik core repro: register SUCCESS but token exchange fails AND
    // a follow-up login also fails. The most actionable user-facing
    // message is "check your email" — better than the legacy
    // "Account created. Sign in to continue." dead end.
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-register" },
    });
    mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
      new Error("token exchange failed"),
    );
    mockLogin.mockResolvedValueOnce({
      loginState: LoginState.FAILURE,
      errorCode: "invalidPassword",
    });
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.state).toBe("email_verification_required");
    expect(data.error).toBeUndefined();
    expect(mockCookiesSet).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("returns 502 with verify-email guidance when login fallback throws", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-register" },
    });
    mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
      new Error("token exchange failed"),
    );
    mockLogin.mockRejectedValueOnce(new Error("login network error"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
    });

    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data.error).toMatch(/verification link/i);
    expect(mockCookiesSet).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it("returns email_verification_required when login fallback SUCCEEDs but second token exchange fails", async () => {
    mockRegister.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-register" },
    });
    mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
      new Error("first exchange failed"),
    );
    mockLogin.mockResolvedValueOnce({
      loginState: LoginState.SUCCESS,
      data: { sessionToken: "tok-login" },
    });
    mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
      new Error("second exchange failed"),
    );
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await callRegister({
      email: "a@b.com",
      password: "password123",
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.state).toBe("email_verification_required");
    expect(mockCookiesSet).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  // Pins the logError migration of the single direct console.error in
  // exchangeOrLoginFallback — the "login fallback returned non-success
  // state" diagnostic. Asserts on the console.error sink because logError
  // forwards there in every env; the Sentry forwarder is prod-only and
  // unit-tested in log.test.ts. (logWixFailure calls in this file are a
  // separate helper with its own migration path.)
  describe("logError migration — non-success state diagnostic", () => {
    it("emits the bracketed '[auth/register] login fallback returned non-success state' prefix with the loginState as the second arg", async () => {
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.SUCCESS,
        data: { sessionToken: "tok-register" },
      });
      mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
        new Error("token exchange failed"),
      );
      mockLogin.mockResolvedValueOnce({
        loginState: LoginState.FAILURE,
        errorCode: "invalidPassword",
      });
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      await callRegister({ email: "a@b.com", password: "password123" });

      // logWixFailure also calls console.error internally — find OUR call
      // by the exact bracketed prefix.
      const ourCall = errSpy.mock.calls.find(
        (c) => c[0] === "[auth/register] login fallback returned non-success state",
      );
      expect(ourCall).toBeDefined();
      expect(ourCall![1]).toBe(LoginState.FAILURE);
      errSpy.mockRestore();
    });

    it("does NOT emit the non-success-state log when the login fallback returns SUCCESS", async () => {
      // Token exchange fails, login fallback succeeds, second token exchange
      // succeeds → user gets tokens, the non-success-state log path is never
      // hit.
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.SUCCESS,
        data: { sessionToken: "tok-register" },
      });
      mockGetMemberTokensForDirectLogin
        .mockRejectedValueOnce(new Error("first exchange failed"))
        .mockResolvedValueOnce({
          accessToken: { value: "a" },
          refreshToken: { value: "r", role: "member" },
        });
      mockLogin.mockResolvedValueOnce({
        loginState: LoginState.SUCCESS,
        data: { sessionToken: "tok-login" },
      });
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const res = await callRegister({
        email: "a@b.com",
        password: "password123",
      });

      expect(res.status).toBe(200);
      const ourCalls = errSpy.mock.calls.filter(
        (c) => c[0] === "[auth/register] login fallback returned non-success state",
      );
      expect(ourCalls).toHaveLength(0);
      errSpy.mockRestore();
    });

    it("does NOT emit the non-success-state log when register itself returns EMAIL_VERIFICATION_REQUIRED (no fallback path)", async () => {
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.EMAIL_VERIFICATION_REQUIRED,
      });
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const res = await callRegister({
        email: "a@b.com",
        password: "password123",
      });

      expect(res.status).toBe(200);
      const ourCalls = errSpy.mock.calls.filter(
        (c) => c[0] === "[auth/register] login fallback returned non-success state",
      );
      expect(ourCalls).toHaveLength(0);
      errSpy.mockRestore();
    });
  });

  // cfw-fpnu finish — godfrey's 2026-05-23 Vercel-log diag found the
  // register route's `getMemberTokensForDirectLogin` (called from
  // exchangeOrLoginFallback) throws for accounts that Wix returns
  // LoginState.SUCCESS for but which still need email verification
  // (verify-required-disguised-as-SUCCESS). Pre-fix every such throw
  // routed through `logWixFailure` → Sentry capture + exit-128 on
  // Vercel. The fix: drop the Sentry capture on that first exchange
  // failure (it's a routine user state, not an outage), and keep the
  // capture only on the genuine-outage path (login fallback also
  // throws). These three tests pin the new boundary.
  describe("cfw-fpnu finish — verify-required exchange throw is NOT a Sentry event", () => {
    beforeEach(() => {
      mockCallVelo.mockClear();
    });

    it("does NOT call logWixFailure when register-SUCCESS + first token exchange throws + login fallback returns verify-required", async () => {
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.SUCCESS,
        data: { sessionToken: "register-tok" },
      });
      mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
        new Error("verify-disguised-as-success — exchange throws"),
      );
      mockLogin.mockResolvedValueOnce({
        loginState: LoginState.EMAIL_VERIFICATION_REQUIRED,
      });

      const res = await callRegister({
        email: "verify-pending@example.com",
        password: "Password123!",
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as { state?: string };
      expect(body.state).toBe("email_verification_required");
      // The whole point of cfw-fpnu finish: no Sentry noise here.
      expect(mockLogWixFailure).not.toHaveBeenCalled();
    });

    it("does NOT call logWixFailure when both exchanges throw and login returns FAILURE (cfw-aik enumeration-prevention path)", async () => {
      // Pre-fix this path fired logWixFailure TWICE — once for the
      // post-register exchange throw, once for the post-login exchange
      // throw. Both are the same verify-required noise.
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.SUCCESS,
        data: { sessionToken: "register-tok" },
      });
      mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
        new Error("first exchange — verify pending"),
      );
      mockLogin.mockResolvedValueOnce({
        loginState: LoginState.FAILURE,
        errorCode: "invalidPassword",
      });

      const res = await callRegister({
        email: "verify-pending2@example.com",
        password: "Password123!",
      });

      expect(res.status).toBe(200);
      expect((await res.json()).state).toBe("email_verification_required");
      expect(mockLogWixFailure).not.toHaveBeenCalled();
    });

    it("STILL calls logWixFailure when the login fallback itself THROWS (real upstream outage)", async () => {
      // Distinguish the verify-required-disguised-as-SUCCESS case (no
      // Sentry) from a genuine Wix outage (Sentry). Login throwing in
      // the fallback is the outage signal — Sentry MUST still capture.
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.SUCCESS,
        data: { sessionToken: "register-tok" },
      });
      mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
        new Error("first exchange — verify pending"),
      );
      mockLogin.mockRejectedValueOnce(new Error("Wix is down"));

      const res = await callRegister({
        email: "outage@example.com",
        password: "Password123!",
      });

      expect(res.status).toBe(502);
      // Exactly one Sentry capture — the login throw. Suppressed
      // first-exchange throw should NOT add to the count.
      expect(mockLogWixFailure).toHaveBeenCalledTimes(1);
      expect(mockLogWixFailure).toHaveBeenCalledWith(
        "auth/register",
        "login fallback threw",
        expect.any(Error),
      );
    });
  });

  // cfw-75e — every register code path that returns
  // `{state: "email_verification_required"}` MUST fire the welcome
  // email trigger server-side. Pre-fix only the SignUpForm client-side
  // direct-sign-in branch fired it, so verified-later users never got
  // a welcome email. The shared helper `respondWithVerifyRequired`
  // owns both the response shape and the trigger fire; these tests
  // pin BOTH code paths that call it.
  describe("cfw-75e — welcome trigger fires on every verify-required branch", () => {
    beforeEach(() => {
      mockCallVelo.mockClear();
      // The trigger respects fixture mode; disable for these tests so
      // we exercise the real Velo path.
      vi.stubEnv("NEXT_PUBLIC_USE_FIXTURE_PRODUCTS", "");
    });

    it("fires queueWelcomeEmail when register returns EMAIL_VERIFICATION_REQUIRED directly", async () => {
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.EMAIL_VERIFICATION_REQUIRED,
      });

      const res = await callRegister({
        email: "direct-verify@example.com",
        password: "Password123!",
      });

      expect(res.status).toBe(200);
      // Fire-and-forget: the response returns immediately and the
      // trigger fires in the background. The mock resolves so the
      // microtask completes within the test tick.
      // Allow the queued microtask to run.
      await Promise.resolve();
      expect(mockCallVelo).toHaveBeenCalledTimes(1);
      expect(mockCallVelo).toHaveBeenCalledWith({
        method: "queueWelcomeEmail",
        args: [{ type: "welcome", email: "direct-verify@example.com" }],
      });
    });

    it("fires queueWelcomeEmail when the fallback path returns verify-required (post-register exchange failure)", async () => {
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.SUCCESS,
        data: { sessionToken: "register-tok" },
      });
      mockGetMemberTokensForDirectLogin.mockRejectedValueOnce(
        new Error("exchange — verify pending"),
      );
      mockLogin.mockResolvedValueOnce({
        loginState: LoginState.EMAIL_VERIFICATION_REQUIRED,
      });

      const res = await callRegister({
        email: "fallback-verify@example.com",
        password: "Password123!",
      });

      expect(res.status).toBe(200);
      await Promise.resolve();
      expect(mockCallVelo).toHaveBeenCalledTimes(1);
      expect(mockCallVelo).toHaveBeenCalledWith({
        method: "queueWelcomeEmail",
        args: [{ type: "welcome", email: "fallback-verify@example.com" }],
      });
    });

    it("does NOT fire queueWelcomeEmail on the direct-sign-in success branch (client fires it from SignUpForm)", async () => {
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.SUCCESS,
        data: { sessionToken: "register-tok" },
      });
      mockGetMemberTokensForDirectLogin.mockResolvedValueOnce({
        accessToken: { value: "a" },
        refreshToken: { value: "r", role: "member" },
      });

      const res = await callRegister({
        email: "instant-signin@example.com",
        password: "Password123!",
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as { ok?: boolean };
      expect(body.ok).toBe(true);
      // Server stays out of the trigger on this branch — SignUpForm
      // owns it client-side per the existing convention.
      await Promise.resolve();
      expect(mockCallVelo).not.toHaveBeenCalled();
    });

    it("trigger failure is non-fatal — verify-required response still ships 200", async () => {
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.EMAIL_VERIFICATION_REQUIRED,
      });
      mockCallVelo.mockRejectedValueOnce(new Error("Velo unreachable"));
      // Swallow the resulting logError → console.error noise.
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const res = await callRegister({
        email: "trigger-fail@example.com",
        password: "Password123!",
      });

      // The trigger error must not block the user-visible response.
      expect(res.status).toBe(200);
      expect((await res.json()).state).toBe("email_verification_required");
      await Promise.resolve();
      errSpy.mockRestore();
    });

    it("skips queueWelcomeEmail in fixture mode (NEXT_PUBLIC_USE_FIXTURE_PRODUCTS=1)", async () => {
      vi.stubEnv("NEXT_PUBLIC_USE_FIXTURE_PRODUCTS", "1");
      mockRegister.mockResolvedValueOnce({
        loginState: LoginState.EMAIL_VERIFICATION_REQUIRED,
      });

      const res = await callRegister({
        email: "fixture@example.com",
        password: "Password123!",
      });

      expect(res.status).toBe(200);
      await Promise.resolve();
      // Fixture mode has no Velo to call.
      expect(mockCallVelo).not.toHaveBeenCalled();
    });
  });
});
