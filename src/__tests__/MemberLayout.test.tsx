import { describe, it, expect, vi, beforeEach } from "vitest";

// cfw-pe7 refactor: the async auth-await moved from (member)/layout.tsx
// into (member)/SessionGate.tsx so the suspension lands inside the
// (member)/loading.tsx Suspense boundary (dashboard skeleton) rather
// than the root home-loading. The cf-w5ks regression guard moved with
// it — the invariant is unchanged, only the test target.

// Mock redirect so it throws a catchable error rather than crashing the test.
const redirectMock = vi.fn((path: string) => {
  throw new Error(`REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({ redirect: (p: string) => redirectMock(p) }));

const getMemberSessionMock = vi.fn<() => Promise<{ memberId: string; tokens: unknown; accessToken: string } | null>>();
vi.mock("@/lib/auth/member", () => ({ getMemberSession: () => getMemberSessionMock() }));

import { SessionGate } from "@/app/(member)/SessionGate";
import MemberLayout, { metadata as memberLayoutMetadata } from "@/app/(member)/layout";

const CHILD = <span data-testid="child">content</span>;

beforeEach(() => {
  redirectMock.mockClear();
  getMemberSessionMock.mockClear();
});

describe("SessionGate — auth guard (cf-w5ks, cfw-pe7-moved)", () => {
  it("redirects unauthenticated users to /account?next=/dashboard", async () => {
    getMemberSessionMock.mockResolvedValue(null);
    await expect(
      SessionGate({ children: CHILD }),
    ).rejects.toThrow("REDIRECT:/account?next=/dashboard");
    expect(redirectMock).toHaveBeenCalledWith("/account?next=/dashboard");
  });

  it("does NOT redirect when session is valid", async () => {
    getMemberSessionMock.mockResolvedValue({
      memberId: "m-1",
      tokens: {},
      accessToken: "tok",
    });
    await expect(SessionGate({ children: CHILD })).resolves.not.toThrow();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("does NOT redirect to /?auth_required=1 (regression guard for cf-w5ks)", async () => {
    getMemberSessionMock.mockResolvedValue(null);
    try {
      await SessionGate({ children: CHILD });
    } catch {
      // expected
    }
    const calls = redirectMock.mock.calls.map(([p]) => p);
    expect(calls).not.toContain("/?auth_required=1");
    expect(calls.some((p) => p.startsWith("/account?next="))).toBe(true);
  });
});

describe("MemberLayout — cfw-pe7 sync wrapper", () => {
  // The layout itself must be synchronous so its render does not trigger
  // the parent (root) Suspense boundary — root loading.tsx is the home-
  // loading skeleton, which blaidd's QA tour caught flashing on every
  // /dashboard/* path. Suspension now lives inside SessionGate and is
  // caught by (member)/loading.tsx.
  it("is a non-async function (returns synchronously)", () => {
    // An async function's `constructor.name` is "AsyncFunction"; a sync
    // function reads as "Function". This pins the cfw-pe7 invariant at
    // the type/runtime boundary.
    expect(MemberLayout.constructor.name).toBe("Function");
    expect(MemberLayout.constructor.name).not.toBe("AsyncFunction");
  });

  it("renders without invoking the session check (auth lives in SessionGate)", () => {
    // Calling MemberLayout directly should not touch getMemberSession —
    // the gate is now a child component that React renders, not a call
    // the layout makes.
    const result = MemberLayout({ children: CHILD });
    // Returns a React element (sync), not a Promise.
    expect(result).toBeDefined();
    expect(typeof (result as { then?: unknown }).then).toBe("undefined");
    expect(getMemberSessionMock).not.toHaveBeenCalled();
  });
});

describe("MemberLayout metadata — cfw-bgb title.template", () => {
  // Pre-fix every /dashboard/* tab shared the generic homepage <title>
  // because no segment in the (member) tree exported a title. The
  // template here composes each child page's short title (e.g. "Orders")
  // into "Orders — Carolina Futons".

  it("exports a title.template that names the brand suffix", () => {
    const title = memberLayoutMetadata.title as {
      template: string;
      default: string;
    };
    expect(title).toBeTypeOf("object");
    expect(title.template).toContain("Carolina Futons");
    // The %s placeholder is the Next.js convention — pin it so a future
    // edit can't silently drop the composition.
    expect(title.template).toContain("%s");
  });

  it("exports a title.default for any /dashboard/* page without its own title", () => {
    const title = memberLayoutMetadata.title as {
      template: string;
      default: string;
    };
    expect(title.default).toBeTypeOf("string");
    expect(title.default.length).toBeGreaterThan(0);
    expect(title.default).toMatch(/Carolina Futons/);
  });

  it("keeps the cfw-9yg noindex on the (member) tree", () => {
    expect(memberLayoutMetadata.robots).toMatchObject({
      index: false,
      follow: false,
    });
  });
});
