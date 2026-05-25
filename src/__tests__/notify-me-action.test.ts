// cfw-b65n: coverage for the Velo success-body inspection added to
// src/app/actions/notify-me.ts. Pre-fix, a 200 { success: false }
// from Velo resolved as { status: "success" } — silent subscription loss.

import { describe, it, expect, beforeEach, vi } from "vitest";

import { submitNotifyMe } from "@/app/actions/notify-me";

const fetchMock = vi.fn<typeof fetch>();
const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  consoleError.mockClear();
  vi.stubEnv("WIX_VELO_SITE_URL", "https://www.carolinafutons.com");
});

function fd(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

const VALID = { email: "test@example.com", productId: "prod_123" };
const IDLE = { status: "idle" as const };

describe("submitNotifyMe — Velo success body inspection (cfw-b65n)", () => {
  it("treats 200 with success:false as error", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: "duplicate-email" }), { status: 200 }),
    );
    const result = await submitNotifyMe(IDLE, fd(VALID));
    expect(result.status).toBe("error");
    expect(consoleError.mock.calls[0]![0]).toMatch(/success:false/);
  });

  it("treats 200 with success:true as success", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    const result = await submitNotifyMe(IDLE, fd(VALID));
    expect(result.status).toBe("success");
  });

  it("treats 200 with no body as success — preserves 204-style contract", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    const result = await submitNotifyMe(IDLE, fd(VALID));
    expect(result.status).toBe("success");
  });

  it("treats 200 with missing success flag as success (lenient)", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ requestId: "req_abc" }), { status: 200 }),
    );
    const result = await submitNotifyMe(IDLE, fd(VALID));
    expect(result.status).toBe("success");
  });
});
