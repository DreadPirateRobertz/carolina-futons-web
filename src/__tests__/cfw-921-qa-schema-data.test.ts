// cfw-921: schema + Wix data layer tests.
// These tests import the REAL listProductQa/insertProductQuestion and mock
// the underlying fetch + optionalEnv primitives (cf-yf2r: rewired from
// ProductQandA collection to Velo /_functions/productQA endpoint).

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

// unstable_cache requires Next.js server infrastructure not present in vitest.
// Mock it as a transparent pass-through: the cached closure still closes over
// productSlug, so the data layer logic is fully exercised.
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => unknown) => fn,
  revalidateTag: vi.fn(),
}));

// ── Mocks: Velo HTTP endpoint primitives ─────────────────────────────────────

vi.mock("@/lib/env", () => ({
  optionalEnv: vi.fn(() => "https://test-site.wixsite.com/mysite"),
}));

const mockItemsSave = vi.fn();
vi.mock("@/lib/wix-client", () => ({
  getWixClient: () => ({ items: { save: (...args: unknown[]) => mockItemsSave(...args) } }),
}));

vi.mock("@/lib/observability/log", () => ({
  logError: vi.fn(),
  logWarn: vi.fn(),
}));

// ── Schema — pure unit tests ─────────────────────────────────────────────────

import {
  coerceQaInput,
  validateQaInput,
  hasQaErrors,
  maskName,
} from "@/lib/qa/qa-schema";

describe("coerceQaInput (cfw-921)", () => {
  it("trims whitespace from string fields", () => {
    const result = coerceQaInput(
      { question: "  Is this easy to convert?  ", name: " Jane Doe " },
      "futon-frames",
    );
    expect(result.question).toBe("Is this easy to convert?");
    expect(result.name).toBe("Jane Doe");
  });

  it("coerces missing name to undefined", () => {
    const result = coerceQaInput({ question: "Hello?" }, "futon-frames");
    expect(result.name).toBeUndefined();
  });

  it("empty name string becomes undefined", () => {
    const result = coerceQaInput({ question: "Q?", name: "   " }, "futon-frames");
    expect(result.name).toBeUndefined();
  });

  it("passes productSlug through", () => {
    const result = coerceQaInput({ question: "Q?" }, "wall-huggers");
    expect(result.productSlug).toBe("wall-huggers");
  });
});

describe("validateQaInput (cfw-921)", () => {
  const base = { productSlug: "p", question: "Does this fold flat?", name: undefined, email: undefined };

  it("passes when question is valid", () => {
    expect(hasQaErrors(validateQaInput(base))).toBe(false);
  });

  it("rejects empty question", () => {
    expect(validateQaInput({ ...base, question: "" }).question).toBeTruthy();
  });

  it("rejects question over 500 characters", () => {
    expect(validateQaInput({ ...base, question: "x".repeat(501) }).question).toBeTruthy();
  });

  it("accepts question exactly 500 characters", () => {
    expect(hasQaErrors(validateQaInput({ ...base, question: "x".repeat(500) }))).toBe(false);
  });

  it("rejects name over 80 characters", () => {
    expect(validateQaInput({ ...base, name: "A".repeat(81) }).name).toBeTruthy();
  });
});

describe("maskName (cfw-921)", () => {
  it("returns Anonymous when name is undefined", () => {
    expect(maskName(undefined)).toBe("Anonymous");
  });

  it("returns single initial with period for one-word name", () => {
    expect(maskName("Jane")).toBe("J.");
  });

  it("returns first + last initial for two-word name", () => {
    expect(maskName("Jane Doe")).toBe("J. D.");
  });

  it("uses first and last word for three-part name", () => {
    expect(maskName("Mary Ann Smith")).toBe("M. S.");
  });
});

// ── product-qa.ts — Velo HTTP data layer (cf-yf2r) ───────────────────────────

import { listProductQa, insertProductQuestion } from "@/lib/wix/product-qa";
import { logError } from "@/lib/observability/log";

const VELO_BASE = "https://test-site.wixsite.com/mysite";

const VELO_ANSWERED: Record<string, unknown> = {
  _id: "qa-1",
  question: "Does it fold flat?",
  memberName: "J. D.",
  createdDate: "2025-01-15T10:00:00.000Z",
  answer: "Yes, lies completely flat.",
  answeredBy: "Carolina Futons Team",
  answeredAt: "2025-01-16T09:00:00.000Z",
  helpfulVotes: 5,
  status: "answered",
};

const VELO_PENDING: Record<string, unknown> = {
  _id: "qa-2",
  question: "What wood is used?",
  createdDate: "2025-02-01T12:00:00.000Z",
  helpfulVotes: 1,
  status: "pending",
};

function makeFetchMock(questions: unknown[]) {
  return vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ questions }),
    text: async () => "",
  });
}

describe("listProductQa (cf-yf2r — Velo endpoint)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("fetches from the Velo productQA endpoint with productId and pageSize", async () => {
    global.fetch = makeFetchMock([VELO_ANSWERED]);
    await listProductQa("futon-frames");
    expect(global.fetch).toHaveBeenCalledWith(
      `${VELO_BASE}/_functions/productQA?productId=futon-frames&pageSize=50`,
      { cache: "no-store" },
    );
  });

  it("encodes special characters in productSlug", async () => {
    global.fetch = makeFetchMock([]);
    await listProductQa("futon frames & sofas");
    const url = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(url).toContain("productId=futon%20frames%20%26%20sofas");
  });

  it("maps memberName → askedBy", async () => {
    global.fetch = makeFetchMock([VELO_ANSWERED]);
    const items = await listProductQa("futon-frames");
    expect(items[0].askedBy).toBe("J. D.");
  });

  it("defaults askedBy to Anonymous when memberName is absent", async () => {
    global.fetch = makeFetchMock([VELO_PENDING]);
    const items = await listProductQa("futon-frames");
    expect(items[0].askedBy).toBe("Anonymous");
  });

  it("maps helpfulVotes → helpfulCount", async () => {
    global.fetch = makeFetchMock([VELO_ANSWERED]);
    const items = await listProductQa("futon-frames");
    expect(items[0].helpfulCount).toBe(5);
  });

  it("defaults helpfulCount to 0 when helpfulVotes is absent", async () => {
    global.fetch = makeFetchMock([{ ...VELO_PENDING, helpfulVotes: undefined }]);
    const items = await listProductQa("futon-frames");
    expect(items[0].helpfulCount).toBe(0);
  });

  it("maps createdDate → askedAt", async () => {
    global.fetch = makeFetchMock([VELO_ANSWERED]);
    const items = await listProductQa("futon-frames");
    expect(items[0].askedAt).toBe("2025-01-15T10:00:00.000Z");
  });

  it("maps answer fields correctly for answered item", async () => {
    global.fetch = makeFetchMock([VELO_ANSWERED]);
    const items = await listProductQa("futon-frames");
    expect(items[0].answer).toBe("Yes, lies completely flat.");
    expect(items[0].answeredBy).toBe("Carolina Futons Team");
    expect(items[0].status).toBe("answered");
  });

  it("answer is undefined for pending item", async () => {
    global.fetch = makeFetchMock([VELO_PENDING]);
    const items = await listProductQa("futon-frames");
    expect(items[0].answer).toBeUndefined();
    expect(items[0].status).toBe("pending");
  });

  it("returns empty array when questions array is empty", async () => {
    global.fetch = makeFetchMock([]);
    const items = await listProductQa("futon-frames");
    expect(items).toHaveLength(0);
  });

  it("throws and calls logError when HTTP response is not ok", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "Internal Server Error",
    });
    await expect(listProductQa("futon-frames")).rejects.toThrow("HTTP 500");
    expect(logError).toHaveBeenCalledWith("product-qa", expect.any(String), expect.any(Error));
  });

  it("sorts results by helpfulCount descending", async () => {
    global.fetch = makeFetchMock([VELO_PENDING, VELO_ANSWERED]); // PENDING first in response
    const items = await listProductQa("futon-frames");
    expect(items[0].helpfulCount).toBeGreaterThanOrEqual(items[1].helpfulCount);
    expect(items[0]._id).toBe("qa-1"); // ANSWERED (5 votes) should be first
  });

  it("defaults askedAt to empty string when createdDate is absent", async () => {
    global.fetch = makeFetchMock([{ ...VELO_PENDING, createdDate: undefined }]);
    const items = await listProductQa("futon-frames");
    expect(items[0].askedAt).toBe("");
  });

  it("defaults status to pending when status field is absent", async () => {
    global.fetch = makeFetchMock([{ ...VELO_ANSWERED, status: undefined }]);
    const items = await listProductQa("futon-frames");
    expect(items[0].status).toBe("pending");
  });

  it("sets productSlug on each returned item", async () => {
    global.fetch = makeFetchMock([VELO_ANSWERED, VELO_PENDING]);
    const items = await listProductQa("wall-huggers");
    expect(items.every((i) => i.productSlug === "wall-huggers")).toBe(true);
  });
});

// cfw-d5gg (mirrors cf-118u): insertProductQuestion was rewired off the
// dead `ProductQandA` Wix CMS collection (cf-yf2r migrated the READ path
// to /_functions/productQA but explicitly deferred the WRITE — see the
// comment at src/lib/wix/product-qa.ts:86-89). The write path now POSTs
// to /_functions/submitProductQuestion (endpoint contract documented in
// docs/qa/email-triggers-e2e-2026-05-05.md:78). These tests pin the
// new contract so a future schema drift surfaces here, not in production
// as a generic transport-error toast.
describe("insertProductQuestion (cfw-d5gg — Velo POST)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function makeOkPost() {
    // cfw-b65n pattern — Velo write endpoints return HTTP 200 with
    // { success: true } on logical success. HTTP-OK alone is not enough;
    // the body must be inspected. Mock reflects the real wire shape so
    // the contract test below has teeth.
    return vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true }),
      text: async () => "",
    });
  }

  it("POSTs to the /_functions/submitProductQuestion Velo endpoint", async () => {
    global.fetch = makeOkPost();
    await insertProductQuestion({
      productSlug: "futon-frames",
      question: "Does it fold?",
      askedBy: "J. D.",
      askedAt: "2025-01-01T00:00:00.000Z",
    });
    const call = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(call[0]).toBe(
      `${VELO_BASE}/_functions/submitProductQuestion`,
    );
    expect(call[1]).toMatchObject({ method: "POST" });
  });

  it("sends productId + question + memberName matching the GET-side payload field names", async () => {
    global.fetch = makeOkPost();
    await insertProductQuestion({
      productSlug: "futon-frames",
      question: "Does it fold?",
      askedBy: "J. D.",
      askedAt: "2025-01-01T00:00:00.000Z",
    });
    const init = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0][1];
    expect(init.headers).toMatchObject({ "content-type": "application/json" });
    const body = JSON.parse(init.body as string);
    // Field names mirror what listProductQa reads back — productSlug is
    // serialized as productId on the wire (same convention cf-yf2r picked
    // for the GET) and askedBy is serialized as memberName.
    expect(body).toMatchObject({
      productId: "futon-frames",
      question: "Does it fold?",
      memberName: "J. D.",
    });
  });

  it("does NOT call client.items.save (collection is dead — cf-yf2r)", async () => {
    global.fetch = makeOkPost();
    await insertProductQuestion({
      productSlug: "futon-frames",
      question: "Does it fold?",
      askedBy: "J. D.",
      askedAt: "2025-01-01T00:00:00.000Z",
    });
    // The ProductQandA Wix CMS collection does not exist. The write path
    // must NOT touch it — regression-lock the cf-yf2r migration.
    expect(mockItemsSave).not.toHaveBeenCalled();
  });

  // cfw-b65n pattern — Velo write endpoints can return HTTP 200 OK with
  // `{ success: false, error: "..." }` when the backend rejects the payload
  // (validation, IDOR pre-check, collection-name mismatch). Without this
  // body check the form would render "Thanks — your question has been
  // submitted." while the write was silently dropped. Regression-lock the
  // body-inspection path so HTTP-OK alone never counts as success.
  it("throws and logs when Velo responds 200 with { success: false }", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: false, error: "validation_failed" }),
      text: async () => "",
    });
    await expect(
      insertProductQuestion({
        productSlug: "futon-frames",
        question: "Q?",
        askedBy: "J. D.",
        askedAt: "2025-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow(/Velo reported failure/);
    expect(logError).toHaveBeenCalledWith(
      "product-qa",
      expect.any(String),
      expect.any(Error),
    );
  });

  it("throws and logs when Velo responds non-2xx", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: async () => "Velo internal",
    });
    await expect(
      insertProductQuestion({
        productSlug: "futon-frames",
        question: "Q?",
        askedBy: "J. D.",
        askedAt: "2025-01-01T00:00:00.000Z",
      }),
    ).rejects.toThrow(/HTTP 500/);
    expect(logError).toHaveBeenCalledWith(
      "product-qa",
      expect.any(String),
      expect.any(Error),
    );
  });
});
