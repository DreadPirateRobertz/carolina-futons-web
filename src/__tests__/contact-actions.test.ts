import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@sentry/nextjs", () => ({
  captureException: vi.fn(),
}));

// cf-ousj: nodemailer mock so SMTP fallback tests don't need a real mailer.
type SendMail = (opts: unknown) => Promise<{ accepted: string[] }>;
const mailMocks = vi.hoisted(() => ({
  sendMail: vi.fn<SendMail>(),
  createTransport: vi.fn<(opts: unknown) => { sendMail: SendMail }>(),
}));
vi.mock("nodemailer", () => ({
  default: { createTransport: mailMocks.createTransport },
  createTransport: mailMocks.createTransport,
}));

import { sendContactForm } from "@/app/contact/actions";

// Endpoint mirrors the WIX_VELO_SITE_URL default in src/lib/env.ts; if that
// default ever changes, this constant must move with it.
const ENDPOINT =
  "https://www.carolinafutons.com/_functions/contactSubmissions";

let fetchMock: ReturnType<typeof vi.fn>;

function fd(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.append(k, v);
  return data;
}

const VALID = {
  name: "Jane Customer",
  email: "jane@example.com",
  subject: "Question about the Monterey",
  message: "Hi — do you ship to Asheville? Thanks.",
};

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Reset nodemailer mocks; default sendMail resolves (SMTP configured).
  mailMocks.sendMail.mockReset();
  mailMocks.sendMail.mockResolvedValue({ accepted: ["carolinafutons@gmail.com"] });
  mailMocks.createTransport.mockReset();
  mailMocks.createTransport.mockImplementation(() => ({ sendMail: mailMocks.sendMail }));
  // Provide SMTP env so trySMTPContact can build a transport in fallback tests.
  process.env.SMTP_HOST = "smtp.example.com";
  process.env.SMTP_PORT = "587";
  process.env.SMTP_USER = "mailer@example.com";
  process.env.SMTP_PASS = "hunter2";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
});

describe("sendContactForm — validation (no network)", () => {
  it("returns field errors when required fields are missing", async () => {
    const result = await sendContactForm(
      null,
      fd({ name: "", email: "", subject: "", message: "" }),
    );
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.errors.name).toBeTruthy();
    expect(result.errors.email).toBeTruthy();
    expect(result.errors.subject).toBeTruthy();
    expect(result.errors.message).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns email-shape error for malformed email", async () => {
    const result = await sendContactForm(
      null,
      fd({ ...VALID, email: "not-an-email" }),
    );
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.errors.email).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns message-length error for too-short messages", async () => {
    const result = await sendContactForm(null, fd({ ...VALID, message: "hi" }));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.errors.message).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("sendContactForm — Velo handoff", () => {
  function ok(body: object = { success: true }) {
    return new Response(JSON.stringify(body), { status: 200 });
  }

  it("POSTs the validated request as JSON with no-store + content-type", async () => {
    fetchMock.mockResolvedValueOnce(ok());
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("success");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe(ENDPOINT);
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    expect((init.headers as Record<string, string>)["content-type"]).toBe(
      "application/json",
    );
    expect(init.signal).toBeDefined();
    const body = JSON.parse(init.body as string);
    // coerceContactRequest drops empty phone; only the populated fields ship
    expect(body).toEqual({
      name: VALID.name,
      email: VALID.email,
      subject: VALID.subject,
      message: VALID.message,
    });
  });

  it("forwards optional phone field when provided", async () => {
    fetchMock.mockResolvedValueOnce(ok());
    await sendContactForm(null, fd({ ...VALID, phone: "828-555-0100" }));
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    const body = JSON.parse(init.body as string);
    expect(body.phone).toBe("828-555-0100");
  });

  it("returns success with no body parse on a 204 No Content", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("success");
  });

  it("falls back to SMTP and returns success when fetch rejects (cf-ousj)", async () => {
    fetchMock.mockRejectedValueOnce(new Error("ECONNRESET"));
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("success");
    expect(mailMocks.sendMail).toHaveBeenCalledTimes(1);
  });

  it("falls back to SMTP and returns success when fetch times out (AbortError) (cf-ousj)", async () => {
    fetchMock.mockRejectedValueOnce(
      Object.assign(new Error("The operation was aborted."), { name: "AbortError" }),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("success");
    expect(mailMocks.sendMail).toHaveBeenCalledTimes(1);
  });

  it("returns generic transportError + echoes values when fetch rejects AND SMTP is unconfigured", async () => {
    delete process.env.SMTP_HOST;
    fetchMock.mockRejectedValueOnce(new Error("ECONNRESET"));
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toBeTruthy();
    expect(result.values.email).toBe(VALID.email);
    expect(result.values.message).toBe(VALID.message);
  });

  it("returns rate-limit copy + echoes values when Velo responds 429", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: false, error: "Too many requests…" }),
        { status: 429 },
      ),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toMatch(/few minutes/i);
    expect(result.values.email).toBe(VALID.email);
  });

  it("surfaces Velo-supplied error message + echoes values on 400", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: false, error: "Invalid email format" }),
        { status: 400 },
      ),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toBe("Invalid email format");
    expect(result.values.email).toBe(VALID.email);
  });

  it("falls back to SMTP and returns success on Velo 500 (cf-ousj)", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: false, error: "Internal server error" }),
        { status: 500 },
      ),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("success");
    expect(mailMocks.sendMail).toHaveBeenCalledTimes(1);
  });

  it("returns generic transportError on Velo 500 when SMTP is also unconfigured (cf-ousj)", async () => {
    delete process.env.SMTP_HOST;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: false, error: "Internal server error" }),
        { status: 500 },
      ),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toBeTruthy();
    expect(result.values.email).toBe(VALID.email);
  });

  it("falls back to SMTP on Velo 502 with unparseable body (cf-ousj)", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{ broken", { status: 502 }));
    const result = await sendContactForm(null, fd(VALID));
    // 502 is a 5xx — SMTP fallback kicks in; with SMTP configured returns success.
    expect(result.status).toBe("success");
    expect(mailMocks.sendMail).toHaveBeenCalledTimes(1);
  });

  it("truncates pathologically-long Velo error strings", async () => {
    const longError = "A".repeat(2000);
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: longError }), {
        status: 400,
      }),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError!.length).toBeLessThanOrEqual(200);
  });

  it("forwards sizeOfInterest in Velo POST body when provided", async () => {
    fetchMock.mockResolvedValueOnce(ok());
    await sendContactForm(null, fd({ ...VALID, sizeOfInterest: "queen" }));
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    const body = JSON.parse(init.body as string);
    expect(body.sizeOfInterest).toBe("queen");
  });

  it("omits sizeOfInterest from Velo POST body when not provided", async () => {
    fetchMock.mockResolvedValueOnce(ok());
    await sendContactForm(null, fd(VALID));
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    const body = JSON.parse(init.body as string);
    expect(body.sizeOfInterest).toBeUndefined();
  });

  // ── cfw-b65n: Velo success body must be inspected ──────────────────────

  it("treats 200 { success: false } as transport failure (cf-tusv root cause)", async () => {
    // Velo wraps 200 with { success, error? } for app-level rejections.
    // Before cfw-b65n the action ignored the body and showed success UI,
    // silently dropping the contact form submission. After the fix this
    // must surface as a transport error so the customer knows to retry.
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: false, error: "duplicate submission" }),
        { status: 200 },
      ),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toBeTruthy();
    // The 200-success-false path uses GENERIC copy (not the 4xx/5xx
    // surfaced-Velo-error path), so the raw error string is not echoed.
    expect(result.transportError).not.toContain("duplicate");
    expect(result.values.email).toBe(VALID.email);
  });

  it("treats 200 with unparseable body as transport failure", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("{ broken", { status: 200 }),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toBeTruthy();
    expect(result.transportError).not.toMatch(/broken/i);
  });

  it("strips trailing slash from WIX_VELO_SITE_URL when building endpoint", async () => {
    // A deploy with a trailing slash in WIX_VELO_SITE_URL would produce
    // a double-slash URL — sibling Velo clients (velo-client.ts,
    // product-qa.ts, community-gallery) already strip; this asserts
    // contact/actions matches.
    vi.stubEnv("WIX_VELO_SITE_URL", "https://www.carolinafutons.com/");
    fetchMock.mockResolvedValueOnce(ok());
    await sendContactForm(null, fd(VALID));
    const [url] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe(ENDPOINT);
    vi.unstubAllEnvs();
  });
});

describe("sendContactForm — Turnstile CAPTCHA", () => {
  function ok(body: object = { success: true }) {
    return new Response(JSON.stringify(body), { status: 200 });
  }

  function turnstileOk() {
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("bypasses CAPTCHA in dev/test when TURNSTILE_SECRET_KEY is absent", async () => {
    // No secret set — test env is not production, so fetch proceeds normally
    fetchMock.mockResolvedValueOnce(ok());
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("success");
    // Only one fetch call (Velo), no Turnstile verify call
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      (fetchMock.mock.calls[0]! as [string])[0],
    ).toContain("contactSubmissions");
  });

  it("proceeds to Velo (not hard-fail) in production when TURNSTILE_SECRET_KEY is absent (cf-ousj degraded-UI mode)", async () => {
    // cf-ousj: removed hard-fail guard. When NEXT_PUBLIC_TURNSTILE_SITE_KEY is
    // absent the widget renders DegradedUI and the server must allow submission.
    vi.stubEnv("NODE_ENV", "production");
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("success");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url] = fetchMock.mock.calls[0]! as [string];
    expect(url).toContain("contactSubmissions");
  });

  it("blocks submission when token is missing and secret is set", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key");
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toMatch(/captcha/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks submission when Turnstile token is rejected", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key");
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false }), { status: 200 }),
    );
    const result = await sendContactForm(
      null,
      fd({ ...VALID, "cf-turnstile-response": "bad-token" }),
    );
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toMatch(/captcha/i);
    // Velo fetch should not be called after CAPTCHA failure
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      (fetchMock.mock.calls[0]! as [string])[0],
    ).toContain("turnstile");
  });

  it("returns network-error copy when Turnstile verify throws", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key");
    fetchMock.mockRejectedValueOnce(new Error("network down"));
    const result = await sendContactForm(
      null,
      fd({ ...VALID, "cf-turnstile-response": "some-token" }),
    );
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toMatch(/verify your request/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("proceeds to Velo after valid Turnstile token", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key");
    fetchMock
      .mockResolvedValueOnce(turnstileOk())
      .mockResolvedValueOnce(ok());
    const result = await sendContactForm(
      null,
      fd({ ...VALID, "cf-turnstile-response": "valid-token" }),
    );
    expect(result.status).toBe("success");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      (fetchMock.mock.calls[0]! as [string])[0],
    ).toContain("turnstile");
    expect(
      (fetchMock.mock.calls[1]! as [string])[0],
    ).toContain("contactSubmissions");
  });
});

// ── SMTP fallback (cf-ousj) ─────────────────────────────────────────────────

describe("sendContactForm — SMTP fallback (cf-ousj)", () => {
  it("sends to BUSINESS.email with [Contact] subject on Velo 503", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: "Service unavailable" }), { status: 503 }),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("success");
    expect(mailMocks.sendMail).toHaveBeenCalledTimes(1);
    const call = mailMocks.sendMail.mock.calls[0]![0] as {
      to: string;
      subject: string;
      text: string;
      replyTo: { name: string; address: string };
    };
    expect(call.to).toBe("carolinafutons@gmail.com");
    expect(call.subject).toBe(`[Contact] ${VALID.subject}`);
    expect(call.text).toContain(VALID.name);
    expect(call.text).toContain(VALID.email);
    expect(call.text).toContain(VALID.message);
    expect(call.replyTo.address).toBe(VALID.email);
  });

  it("includes phone in SMTP body when provided", async () => {
    fetchMock.mockResolvedValueOnce(new Response("err", { status: 500 }));
    await sendContactForm(null, fd({ ...VALID, phone: "828-555-0100" }));
    const call = mailMocks.sendMail.mock.calls[0]![0] as { text: string };
    expect(call.text).toContain("828-555-0100");
  });

  it("includes sizeOfInterest in SMTP body when provided", async () => {
    fetchMock.mockResolvedValueOnce(new Response("err", { status: 500 }));
    await sendContactForm(null, fd({ ...VALID, sizeOfInterest: "queen" }));
    const call = mailMocks.sendMail.mock.calls[0]![0] as { text: string };
    expect(call.text).toContain("queen");
  });

  it("returns generic error when SMTP sendMail throws after Velo 500", async () => {
    fetchMock.mockResolvedValueOnce(new Response("err", { status: 500 }));
    mailMocks.sendMail.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toBeTruthy();
    expect(result.values.email).toBe(VALID.email);
    expect(result.values.message).toBe(VALID.message);
  });

  it("does NOT use SMTP fallback for Velo 4xx client errors", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: "Bad request" }), { status: 400 }),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    expect(mailMocks.sendMail).not.toHaveBeenCalled();
  });

  it("does NOT use SMTP fallback for Velo 429 rate-limit", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false }), { status: 429 }),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    if (result.status !== "error") return;
    expect(result.transportError).toMatch(/few minutes/i);
    expect(mailMocks.sendMail).not.toHaveBeenCalled();
  });

  it("does NOT use SMTP fallback for Velo 200 { success: false } (app-level rejection)", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: "duplicate" }), { status: 200 }),
    );
    const result = await sendContactForm(null, fd(VALID));
    expect(result.status).toBe("error");
    expect(mailMocks.sendMail).not.toHaveBeenCalled();
  });
});
