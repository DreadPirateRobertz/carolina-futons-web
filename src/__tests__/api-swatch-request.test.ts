import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// Covers the logError migration for /api/swatch-request. Two error paths:
//   - Velo HTTP non-2xx → logError("swatch-request", "Velo responded with non-2xx", res.status)
//   - fetch reject       → logError("swatch-request", "fetch failed", err)
//
// Asserts on the console.error sink because logError forwards there in
// every env; the Sentry forwarder is prod-only and unit-tested in
// log.test.ts.

const TEST_VELO_BASE = "https://www.example-velo.com";

function makeRequest(body: unknown): Request {
  return new Request("http://localhost/api/swatch-request", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const VALID_BODY = {
  swatchIds: ["sw-1"],
  contactInfo: {
    firstName: "Jane",
    lastName: "Doe",
    email: "jane@example.com",
    address1: "1 Main St",
    city: "Asheville",
    state: "NC",
    zip: "28801",
  },
  productSlug: "kingston-futon",
};

let fetchMock: ReturnType<typeof vi.fn>;
let errSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv("WIX_VELO_SITE_URL", TEST_VELO_BASE);
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  errSpy.mockRestore();
});

async function route() {
  const mod = await import("@/app/api/swatch-request/route");
  return mod.POST;
}

describe("POST /api/swatch-request — logError migration", () => {
  it("emits '[swatch-request] Velo responded with non-2xx' with the status as the second arg on Velo non-2xx", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("upstream down", { status: 503 }),
    );
    const POST = await route();
    const res = await POST(makeRequest(VALID_BODY));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("velo-error");
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy.mock.calls[0]![0]).toBe(
      "[swatch-request] Velo responded with non-2xx",
    );
    // Status preserved as the second arg — same diagnostic surface as
    // the pre-migration console.error(prefix, res.status) call.
    expect(errSpy.mock.calls[0]![1]).toBe(503);
  });

  it("emits '[swatch-request] fetch failed' with the thrown err on fetch reject", async () => {
    const thrown = new Error("ECONNRESET");
    fetchMock.mockRejectedValueOnce(thrown);
    const POST = await route();
    const res = await POST(makeRequest(VALID_BODY));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("velo-unreachable");
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy.mock.calls[0]![0]).toBe("[swatch-request] fetch failed");
    expect(errSpy.mock.calls[0]![1]).toBe(thrown);
  });

  it("does NOT log on the happy path (Velo 2xx)", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    const POST = await route();
    const res = await POST(makeRequest(VALID_BODY));
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
    expect(errSpy).not.toHaveBeenCalled();
  });

  // cfw-b65n: Velo can return 200 { success: false } for app-level rejections.
  it("treats 200 with success:false as 502 velo-error (cfw-b65n)", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: "duplicate-request" }), { status: 200 }),
    );
    const POST = await route();
    const res = await POST(makeRequest(VALID_BODY));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe("velo-error");
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(errSpy.mock.calls[0]![0]).toMatch(/success:false/);
  });

  it("treats 200 with success:true as success (cfw-b65n positive)", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    const POST = await route();
    const res = await POST(makeRequest(VALID_BODY));
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
  });

  it("treats 200 with no body as success — preserves 204-style contract (cfw-b65n)", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    const POST = await route();
    const res = await POST(makeRequest(VALID_BODY));
    expect(res.status).toBe(200);
  });
});
