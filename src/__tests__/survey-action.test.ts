// cfw-grj: coverage for src/app/actions/survey.ts +
// src/app/survey/survey-state.ts. submitSurvey is the only NPS
// endpoint hitting Velo's submitSurvey HTTP function. Risks pinned:
// score-validation off-by-one (0 OR 10 must pass; -1 OR 11 must
// reject), missing-env-var swallowed silently (NPS data loss),
// non-2xx response treated as success, network throw crashing the
// action instead of returning error state.

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
} from "vitest";

// cf-y2wg: the survey post path requires a SiteMember Bearer token —
// the Velo HTTP function rejects unauthenticated POSTs with 401. The
// action must resolve the member session from cookies and forward the
// accessToken so logged-in respondents can actually submit. Stubbed
// here so the unit tests can assert both the authenticated-forward and
// the no-session early-return without exercising the real cookie/Wix
// client stack.
vi.mock("@/lib/auth/member", () => ({
  getMemberSession: vi.fn(),
}));

import { submitSurvey } from "@/app/actions/survey";
import { initialSurveyActionState } from "@/app/survey/survey-state";
import { getMemberSession } from "@/lib/auth/member";

const fetchMock = vi.fn<typeof fetch>();
const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  consoleError.mockClear();
  vi.stubEnv("WIX_VELO_SITE_URL", "https://www.carolinafutons.com");
  // Default: a happy member session is present. The "no session" path
  // overrides this per-test.
  vi.mocked(getMemberSession).mockResolvedValue({
    tokens: {} as never,
    accessToken: "member-access-token",
    memberId: "m-1",
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.mocked(getMemberSession).mockReset();
});

function fd(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
}

const IDLE = { status: "idle" } as const;

describe("initialSurveyActionState", () => {
  it("mounts in 'idle' status (regression guard against pre-error state)", () => {
    expect(initialSurveyActionState.status).toBe("idle");
  });

  it("idle variant has ONLY { status } (no stale error fields)", () => {
    expect(Object.keys(initialSurveyActionState)).toEqual(["status"]);
  });
});

describe("submitSurvey — score validation", () => {
  it.each([
    ["min boundary (0)", "0"],
    ["mid (5)", "5"],
    ["max boundary (10)", "10"],
  ])("accepts %s and reaches the fetch path", async (_label, score) => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await submitSurvey(IDLE, fd({ score }));

    expect(result.status).toBe("success");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["below range", "-1"],
    ["above range", "11"],
    ["non-numeric", "foo"],
    ["empty", ""],
  ])("rejects %s with 'choose a score from 0 to 10'", async (_label, score) => {
    const result = await submitSurvey(IDLE, fd({ score }));

    expect(result).toEqual({
      status: "error",
      error: "Please choose a score from 0 to 10.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("parseInt-rounds float input ('5.5' → 5) — float is technically accepted (not validated, document the actual behaviour)", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await submitSurvey(IDLE, fd({ score: "5.5" }));

    expect(result.status).toBe("success");
    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(init?.body as string).score).toBe(5);
  });
});

describe("submitSurvey — WIX_VELO_SITE_URL handling", () => {
  it("returns generic error AND logs when WIX_VELO_SITE_URL is unset", async () => {
    vi.stubEnv("WIX_VELO_SITE_URL", "");

    const result = await submitSurvey(IDLE, fd({ score: "8" }));

    expect(result).toEqual({
      status: "error",
      error: "Couldn't save your response — please try again shortly.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledWith(
      "[survey] WIX_VELO_SITE_URL not set",
    );
  });

  it("strips trailing slash from base URL before appending /_functions/submitSurvey", async () => {
    vi.stubEnv("WIX_VELO_SITE_URL", "https://www.carolinafutons.com/");
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    await submitSurvey(IDLE, fd({ score: "8" }));

    const [url] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://www.carolinafutons.com/_functions/submitSurvey");
  });
});

describe("submitSurvey — fetch contract", () => {
  it("POSTs JSON body { score, comments, orderId } with content-type header", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    await submitSurvey(
      IDLE,
      fd({ score: "9", comments: "Great service", orderId: "ord-123" }),
    );

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["content-type"]).toBe(
      "application/json",
    );
    expect(JSON.parse(init?.body as string)).toEqual({
      score: 9,
      comments: "Great service",
      orderId: "ord-123",
    });
  });

  // cf-y2wg: Velo's post_submitSurvey requires a SiteMember context
  // (currentMember.getMember() must resolve). Without the Bearer header
  // every authenticated user's submission was silently 401'd. Pin this
  // so a future rewrite doesn't drop the header and re-break NPS.
  it("forwards Authorization: Bearer <accessToken> from the member session", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    await submitSurvey(IDLE, fd({ score: "8", orderId: "ord-1" }));

    const [, init] = fetchMock.mock.calls[0]!;
    expect((init?.headers as Record<string, string>).authorization).toBe(
      "Bearer member-access-token",
    );
  });

  it("trims whitespace from comments + orderId before sending", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    await submitSurvey(
      IDLE,
      fd({ score: "7", comments: "  trimmed  ", orderId: "  ord-1  " }),
    );

    const [, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse(init?.body as string);
    expect(body.comments).toBe("trimmed");
    expect(body.orderId).toBe("ord-1");
  });

  it("missing comments + orderId default to empty strings (not undefined)", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    await submitSurvey(IDLE, fd({ score: "5" }));

    const [, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse(init?.body as string);
    expect(body.comments).toBe("");
    expect(body.orderId).toBe("");
  });

  it("disables Next fetch cache (no-store) — survey responses must POST every time", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    await submitSurvey(IDLE, fd({ score: "5" }));

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.cache).toBe("no-store");
  });

  it("attaches an AbortSignal so the fetch can time out", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    await submitSurvey(IDLE, fd({ score: "5" }));

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.signal).toBeDefined();
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });
});

// cf-y2wg: when no member session is present, the Velo backend will
// 401. Short-circuit on the cfw side so the user gets a clear
// "please sign in to share feedback" message instead of the generic
// transient-error toast. Also saves a wasted Velo roundtrip.
describe("submitSurvey — anonymous (no session) short-circuit", () => {
  it("returns auth-required error WITHOUT calling fetch when getMemberSession is null", async () => {
    vi.mocked(getMemberSession).mockResolvedValueOnce(null);

    const result = await submitSurvey(IDLE, fd({ score: "8" }));

    expect(result).toEqual({
      status: "error",
      error:
        "Please sign in to share your feedback — your response is tied to your order.",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("submitSurvey — response handling", () => {
  it("200 response → { status: 'success' }", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await submitSurvey(IDLE, fd({ score: "8" }));

    expect(result).toEqual({ status: "success" });
  });

  it.each([400, 401, 403, 404, 500, 502, 503])(
    "%d response → generic error + log",
    async (status) => {
      fetchMock.mockResolvedValueOnce(new Response(null, { status }));

      const result = await submitSurvey(IDLE, fd({ score: "8" }));

      expect(result).toEqual({
        status: "error",
        error: "Couldn't save your response — please try again shortly.",
      });
      expect(consoleError).toHaveBeenCalledWith(
        "[survey] Velo responded with non-2xx",
        status,
      );
    },
  );

  it("fetch rejects (network / timeout) → generic error + log", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));

    const result = await submitSurvey(IDLE, fd({ score: "8" }));

    expect(result).toEqual({
      status: "error",
      error: "Couldn't save your response — please try again shortly.",
    });
    expect(consoleError).toHaveBeenCalledWith(
      "[survey] fetch failed",
      expect.any(TypeError),
    );
  });
});

// Pins the logError migration of the 3 survey action error paths.
// Asserts on the console.error sink because logError forwards there in
// every env; the Sentry forwarder is prod-only and unit-tested in
// log.test.ts.
describe("submitSurvey — logError migration", () => {
  it("emits '[survey] WIX_VELO_SITE_URL not set' as a single-arg log when env is unset", async () => {
    vi.stubEnv("WIX_VELO_SITE_URL", "");
    await submitSurvey(IDLE, fd({ score: "8" }));
    expect(consoleError.mock.calls[0]![0]).toBe(
      "[survey] WIX_VELO_SITE_URL not set",
    );
    // logError with no err is called single-arg — guards against an
    // accidental trailing undefined slot.
    expect(consoleError.mock.calls[0]!.length).toBe(1);
  });

  it("emits '[survey] Velo responded with non-2xx' with the numeric status as the second arg on non-2xx", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await submitSurvey(IDLE, fd({ score: "8" }));
    expect(consoleError.mock.calls[0]![0]).toBe(
      "[survey] Velo responded with non-2xx",
    );
    expect(consoleError.mock.calls[0]![1]).toBe(503);
  });

  it("emits '[survey] fetch failed' with the thrown err as the second arg on fetch reject", async () => {
    const thrown = new TypeError("fetch failed");
    fetchMock.mockRejectedValueOnce(thrown);
    await submitSurvey(IDLE, fd({ score: "8" }));
    expect(consoleError.mock.calls[0]![0]).toBe("[survey] fetch failed");
    expect(consoleError.mock.calls[0]![1]).toBe(thrown);
  });

  // cfw-b65n: Velo can return 200 { success: false } for app-level rejections.
  it("treats 200 with success:false as error (cfw-b65n)", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: "survey-closed" }), { status: 200 }),
    );
    const result = await submitSurvey(IDLE, fd({ score: "8" }));
    expect(result.status).toBe("error");
    expect(consoleError.mock.calls[0]![0]).toMatch(/success:false/);
  });

  it("treats 200 with success:true as success (cfw-b65n positive)", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    const result = await submitSurvey(IDLE, fd({ score: "8" }));
    expect(result.status).toBe("success");
  });
});
