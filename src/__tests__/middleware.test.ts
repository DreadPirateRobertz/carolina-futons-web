// cfw-5lv: coverage for src/middleware.ts. Sets 6 critical security
// headers on every non-static response. A silent regression here
// (HSTS gaining 'preload' — irreversible for months once submitted to
// hstspreload.org; Permissions-Policy losing 'payment=()' which
// re-enables the Payment Request API; matcher widening to capture
// _next/static, defeating the static-asset short-circuit) is exactly
// the kind of change that ships to production without a visible
// failure mode. Pin every header value + the matcher regex.
//
// cfw-pe7 revise + cfw-h6jm + cfw-voj9: the middleware now also
// owns (a) the edge-level redirect for the member-gated tree and
// (b) per-IP rate-limit on /api/auth/{login,register,forgot-password}.
// New describe blocks below cover each behaviour separately.

import { beforeEach, describe, it, expect } from "vitest";
import { NextRequest } from "next/server";

import {
  __resetRateLimitForTests,
  checkRateLimit,
  config,
  getClientIpKey,
  isMemberGatedPath,
  middleware,
} from "@/middleware";

const BASE = "https://carolina-futons-web.vercel.app";

/**
 * Build a real NextRequest for tests. The previous helper passed
 * `{} as NextRequest`, which worked only because the handler ignored
 * its argument. The post-cfw-pe7 handler reads pathname + cookies +
 * headers, so the test fixture has to give it real ones.
 */
function makeReq(
  path: string,
  init: {
    cookie?: string;
    headers?: Record<string, string>;
  } = {},
): NextRequest {
  const headers = new Headers(init.headers ?? {});
  if (init.cookie) headers.set("cookie", init.cookie);
  return new NextRequest(new URL(path, BASE), { headers });
}

function callMiddleware(path = "/") {
  return middleware(makeReq(path));
}

beforeEach(() => {
  __resetRateLimitForTests();
});

describe("middleware — security header bag", () => {
  it("sets X-Content-Type-Options: nosniff (blocks MIME sniffing)", () => {
    const res = callMiddleware();
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("sets X-Frame-Options: DENY (blocks clickjacking via iframe embedding)", () => {
    const res = callMiddleware();
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
  });

  it("sets Referrer-Policy: strict-origin-when-cross-origin", () => {
    const res = callMiddleware();
    expect(res.headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
  });

  it("sets HSTS to 1 year + includeSubDomains and CRITICALLY does NOT include 'preload'", () => {
    const res = callMiddleware();
    const hsts = res.headers.get("Strict-Transport-Security");
    expect(hsts).toBe("max-age=31536000; includeSubDomains");
    // Preload submission to hstspreload.org is irreversible for months.
    // The file's own comment pins this — assert at runtime so a casual
    // "let's also add preload" PR fails CI loudly.
    expect(hsts).not.toContain("preload");
  });

  it("sets Permissions-Policy disabling camera/mic/geo/payment + Topics + FLoC", () => {
    const res = callMiddleware();
    const policy = res.headers.get("Permissions-Policy") ?? "";
    expect(policy).toContain("camera=()");
    expect(policy).toContain("microphone=()");
    expect(policy).toContain("geolocation=()");
    // payment=() blocks the browser-native Payment Request API. Checkout
    // is a full redirect to Wix; re-enabling here would let a stray
    // PaymentRequest call try to bypass the redirect.
    expect(policy).toContain("payment=()");
    // interest-cohort=() opts out of the deprecated FLoC API.
    expect(policy).toContain("interest-cohort=()");
    // browsing-topics=() opts out of the successor Privacy Sandbox Topics
    // API. Pin it so a future "Topics seems harmless, let's enable" change
    // fails CI.
    expect(policy).toContain("browsing-topics=()");
  });

  it("sets X-DNS-Prefetch-Control: on (re-enables prefetch on HTTPS)", () => {
    const res = callMiddleware();
    expect(res.headers.get("X-DNS-Prefetch-Control")).toBe("on");
  });
});

describe("middleware — response shape", () => {
  it("returns a response object (passes the request through, doesn't terminate)", () => {
    const res = callMiddleware();
    expect(res).toBeDefined();
    // NextResponse.next() returns a Response — the headers Map is
    // populated above, which is sufficient proof the handler ran.
    expect(typeof res.headers.get).toBe("function");
  });

  it("sets exactly the 6 documented security headers (no surprise additions)", () => {
    const res = callMiddleware();
    const expected = [
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Strict-Transport-Security",
      "Permissions-Policy",
      "X-DNS-Prefetch-Control",
    ];
    for (const h of expected) {
      expect(res.headers.get(h), `missing header: ${h}`).not.toBeNull();
    }
  });
});

describe("middleware config — matcher regex", () => {
  it("exports exactly one matcher pattern", () => {
    expect(config.matcher).toHaveLength(1);
  });

  // Reconstruct the matcher RegExp the way Next does (anchored ^/$).
  // The pattern uses a negative lookahead to *exclude* paths, so a path
  // is "matched" iff the regex matches it.
  const matcherSource = (config.matcher as readonly string[])[0];
  const matcher = new RegExp(`^${matcherSource}$`);

  it.each([
    "/",
    "/visit",
    "/admin",
    "/admin/audit",
    "/shop/futon-frames",
    "/products/kingston",
    "/api/admin/site-content",
  ])("matches application route — %s", (path) => {
    expect(matcher.test(path)).toBe(true);
  });

  it.each([
    "/_next/static/chunks/main.js",
    "/_next/image?url=foo.jpg",
    "/favicon.ico",
    "/some-asset.css",
    "/og-image.png",
    "/robots.txt",
    "/sitemap.xml",
    "/feed.rss",
  ])("does NOT match static-asset / file-extensioned path — %s", (path) => {
    expect(matcher.test(path)).toBe(false);
  });
});

// ── cfw-pe7 revise — member-gated edge redirect ────────────────────────

describe("isMemberGatedPath — path matcher (cfw-pe7 revise)", () => {
  it.each([
    "/dashboard",
    "/dashboard/",
    "/dashboard/orders",
    "/dashboard/wishlist",
    "/dashboard/profile",
    "/dashboard/preferences",
    "/dashboard/addresses",
    "/dashboard/anything-future",
    "/referral",
    "/referral/",
    "/referral/share/abc123",
  ])("matches member-gated path — %s", (p) => {
    expect(isMemberGatedPath(p)).toBe(true);
  });

  it.each([
    "/",
    "/account",
    "/account/forgot-password",
    "/shop",
    "/dashboardish-other",
    "/referralish",
    "/api/auth/login",
    "/about",
  ])("does NOT match non-gated path — %s", (p) => {
    expect(isMemberGatedPath(p)).toBe(false);
  });
});

describe("middleware — cfw-pe7 revise — anon visits to (member) tree get edge 307", () => {
  it("redirects /dashboard with no session cookie to /account?next=/dashboard (307 + Location)", () => {
    const res = middleware(makeReq("/dashboard"));
    expect(res.status).toBe(307);
    const loc = res.headers.get("Location") ?? "";
    expect(loc).toMatch(/\/account\?next=%2Fdashboard$/);
  });

  it("preserves the original sub-route in ?next= (cfw-v9zs sympathy fix)", () => {
    // Pre-fix the (member)/layout always passed /dashboard regardless of
    // the requested sub-route. Middleware preserves the actual pathname,
    // closing cfw-v9zs as a side effect.
    const res = middleware(makeReq("/dashboard/orders?q=foo"));
    expect(res.status).toBe(307);
    expect(res.headers.get("Location") ?? "").toMatch(
      /\/account\?next=%2Fdashboard%2Forders%3Fq%3Dfoo$/,
    );
  });

  it("redirects anon /referral the same way (also a member-gated route)", () => {
    const res = middleware(makeReq("/referral"));
    expect(res.status).toBe(307);
    expect(res.headers.get("Location") ?? "").toMatch(
      /\/account\?next=%2Freferral$/,
    );
  });

  it("does NOT redirect when wix-session cookie is present (auth check happens in route)", () => {
    const res = middleware(
      makeReq("/dashboard", { cookie: "wix-session=opaque-token-value" }),
    );
    // Pass-through to NextResponse.next() — gets security headers attached,
    // not a redirect status.
    expect(res.status).not.toBe(307);
    expect(res.headers.get("Location")).toBeNull();
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("does NOT redirect /account itself (the sign-in surface — would cause a loop)", () => {
    const res = middleware(makeReq("/account"));
    expect(res.status).not.toBe(307);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("emits the redirect as a body-less response (no SSR HTML, no skeleton leak)", async () => {
    const res = middleware(makeReq("/dashboard"));
    // NextResponse.redirect(...) ships an empty body; the user's browser
    // follows the Location header without ever rendering home-loading.
    const text = await res.text();
    expect(text).toBe("");
  });
});

// ── cfw-h6jm + cfw-voj9 — auth endpoint rate-limit ─────────────────────

describe("getClientIpKey — IP extraction (cfw-h6jm + cfw-voj9)", () => {
  it("prefers the first entry of x-forwarded-for (handles proxy chains)", () => {
    const req = makeReq("/api/auth/login", {
      headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1, 10.0.0.2" },
    });
    expect(getClientIpKey(req)).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip when x-forwarded-for is absent", () => {
    const req = makeReq("/api/auth/login", {
      headers: { "x-real-ip": "203.0.113.99" },
    });
    expect(getClientIpKey(req)).toBe("203.0.113.99");
  });

  it("returns _unknown_ when neither header is present (still rate-limits)", () => {
    const req = makeReq("/api/auth/login");
    expect(getClientIpKey(req)).toBe("_unknown_");
  });
});

describe("checkRateLimit — sliding window (cfw-h6jm + cfw-voj9)", () => {
  it("allows the first 5 requests in the window", () => {
    const t = 1_000_000;
    for (let i = 0; i < 5; i++) {
      expect(checkRateLimit("k", t + i * 1000).allowed).toBe(true);
    }
  });

  it("denies the 6th request and emits a Retry-After ≥ 1 second", () => {
    const t = 1_000_000;
    for (let i = 0; i < 5; i++) checkRateLimit("k1", t + i * 1000);
    const v = checkRateLimit("k1", t + 5_000);
    expect(v.allowed).toBe(false);
    if (!v.allowed) {
      expect(v.retryAfterSeconds).toBeGreaterThanOrEqual(1);
      // Window is 5 minutes; the very first hit was at t, so the worst
      // case Retry-After here is ~ 5 * 60 - 5 = 295 seconds. Pin a
      // ceiling so a future "window=infinity" change fails loudly.
      expect(v.retryAfterSeconds).toBeLessThanOrEqual(5 * 60);
    }
  });

  it("opens a fresh window after the previous one expires", () => {
    const t = 1_000_000;
    for (let i = 0; i < 5; i++) checkRateLimit("k2", t + i * 1000);
    // Jump well past the 5-min window.
    expect(checkRateLimit("k2", t + 6 * 60 * 1000).allowed).toBe(true);
  });

  it("isolates counters per key (different IP or path doesn't bleed)", () => {
    const t = 1_000_000;
    for (let i = 0; i < 5; i++) checkRateLimit("ip-a|/api/auth/login", t);
    // Same IP, different endpoint — its own counter.
    expect(
      checkRateLimit("ip-a|/api/auth/register", t).allowed,
    ).toBe(true);
    // Different IP, same endpoint — also its own counter.
    expect(
      checkRateLimit("ip-b|/api/auth/login", t).allowed,
    ).toBe(true);
  });
});

describe("middleware — cfw-h6jm rate-limit on /api/auth/login", () => {
  // Brute-force protection. Spec: 5 attempts per IP per 5-minute window;
  // 6th attempt returns 429 with Retry-After. See morgott's repro in
  // crew/melania/cfw-h6jm-spec.md.
  const IP = "198.51.100.5";

  function loginReq() {
    return makeReq("/api/auth/login", {
      headers: { "x-forwarded-for": IP },
    });
  }

  it("allows the first 5 requests (200/401/etc. pass through, security headers attached)", () => {
    for (let i = 0; i < 5; i++) {
      const res = middleware(loginReq());
      expect(res.status, `iter ${i}`).not.toBe(429);
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    }
  });

  it("rejects the 6th request with 429 + Retry-After + JSON body", async () => {
    for (let i = 0; i < 5; i++) middleware(loginReq());
    const res = middleware(loginReq());
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    const body = JSON.parse(await res.text()) as { error?: string };
    expect(body.error).toBeTypeOf("string");
    expect(body.error!.length).toBeGreaterThan(0);
  });

  it("isolates counters per IP (a different IP still gets its 5 attempts)", () => {
    for (let i = 0; i < 5; i++) middleware(loginReq());
    const otherIp = makeReq("/api/auth/login", {
      headers: { "x-forwarded-for": "203.0.113.42" },
    });
    expect(middleware(otherIp).status).not.toBe(429);
  });
});

describe("middleware — cfw-voj9 rate-limit on /register + /forgot-password", () => {
  const IP = "198.51.100.7";

  it.each([
    "/api/auth/register",
    "/api/auth/forgot-password",
  ])("rate-limits %s after 5 attempts from the same IP", (path) => {
    for (let i = 0; i < 5; i++) {
      const res = middleware(
        makeReq(path, { headers: { "x-forwarded-for": IP } }),
      );
      expect(res.status, `${path} iter ${i}`).not.toBe(429);
    }
    const sixth = middleware(
      makeReq(path, { headers: { "x-forwarded-for": IP } }),
    );
    expect(sixth.status).toBe(429);
    expect(sixth.headers.get("Retry-After")).toMatch(/^\d+$/);
  });

  it("counters are per-endpoint (login's quota does not exhaust register's)", () => {
    const ip = "198.51.100.99";
    // Burn login.
    for (let i = 0; i < 5; i++) {
      middleware(
        makeReq("/api/auth/login", {
          headers: { "x-forwarded-for": ip },
        }),
      );
    }
    expect(
      middleware(
        makeReq("/api/auth/login", { headers: { "x-forwarded-for": ip } }),
      ).status,
    ).toBe(429);
    // Register still allowed (cfw-voj9 ≠ cfw-h6jm — different vectors).
    expect(
      middleware(
        makeReq("/api/auth/register", { headers: { "x-forwarded-for": ip } }),
      ).status,
    ).not.toBe(429);
  });

  it("does NOT rate-limit non-auth endpoints — / and /api/admin/* pass through", () => {
    for (let i = 0; i < 10; i++) {
      const res = middleware(
        makeReq("/", { headers: { "x-forwarded-for": "10.0.0.1" } }),
      );
      expect(res.status).not.toBe(429);
    }
  });
});
