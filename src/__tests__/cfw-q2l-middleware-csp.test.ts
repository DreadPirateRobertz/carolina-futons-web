// cfw-q2l: middleware emits Content-Security-Policy-Report-Only with the
// drafted Phase 1 baseline.
//
// Assertions are STRUCTURAL — verify each directive is present + that
// 'unsafe-inline' is allow-listed on script-src per the dangerouslySetInnerHTML
// inventory (12 sites). Phase 3 will narrow this; the test pins the Phase 1
// baseline so a future PR that drops a critical source (e.g. Sentry CDN)
// in pursuit of tightening fails CI before merging.
//
// We don't enforce the exact byte string — only that each directive is
// present and certain hosts are allowed — so cosmetic reordering /
// whitespace-normalisation doesn't break the test.

import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";

import { middleware } from "@/middleware";

function call(): Headers {
  const req = new NextRequest("https://carolinafutons.com/");
  const res = middleware(req);
  return res.headers;
}

describe("cfw-q2l middleware — CSP-Report-Only baseline", () => {
  it("sets Content-Security-Policy-Report-Only", () => {
    const csp = call().get("Content-Security-Policy-Report-Only");
    expect(csp).toBeTruthy();
    expect(typeof csp).toBe("string");
  });

  it("does NOT set the enforcing Content-Security-Policy header in Phase 1", () => {
    expect(call().get("Content-Security-Policy")).toBeNull();
  });

  it("includes default-src 'self' baseline", () => {
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toMatch(/default-src 'self'/);
  });

  it("allows 'unsafe-inline' on script-src (12 analytics-bootstrap inline scripts)", () => {
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toMatch(/script-src[^;]+ 'unsafe-inline'/);
  });

  it("allow-lists the four marketing pixel hosts on script-src", () => {
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toContain("https://www.googletagmanager.com");
    expect(csp).toContain("https://connect.facebook.net");
    expect(csp).toContain("https://analytics.tiktok.com");
    expect(csp).toContain("https://ct.pinterest.com");
  });

  it("allow-lists Cloudflare Turnstile on script-src + frame-src", () => {
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toContain("https://challenges.cloudflare.com");
    expect(csp).toMatch(/frame-src[^;]+ https:\/\/challenges\.cloudflare\.com/);
  });

  // cfw-oh70: /visit page embeds Google Maps via
  //   <iframe src="https://maps.google.com/maps?q=...&output=embed">
  // The pre-cfw-oh70 frame-src whitelisted www.google.com only, so the
  // maps.google.com origin was a report-only violation today and would
  // hard-fail on Phase 2 enforcement. Adding maps.google.com unblocks
  // the embed; maps.googleapis.com covers tile/asset sub-frames the
  // Maps embed loads internally so the policy doesn't pop in two
  // commits when enforcement flips.
  it("cfw-oh70: allow-lists Google Maps hosts on frame-src (/visit embed)", () => {
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toMatch(/frame-src[^;]+ https:\/\/maps\.google\.com/);
    expect(csp).toMatch(/frame-src[^;]+ https:\/\/maps\.googleapis\.com/);
  });

  it("allow-lists Wix CDN hosts on img-src", () => {
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toMatch(/img-src[^;]+ https:\/\/static\.wixstatic\.com/);
    expect(csp).toMatch(/img-src[^;]+ https:\/\/video\.wixstatic\.com/);
  });

  it("allow-lists Sentry ingest hosts on connect-src", () => {
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toMatch(/connect-src[^;]+ https:\/\/\*\.sentry\.io/);
    expect(csp).toMatch(/connect-src[^;]+ https:\/\/\*\.ingest\.sentry\.io/);
  });

  it("locks down object-src and frame-ancestors", () => {
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toMatch(/object-src 'none'/);
    expect(csp).toMatch(/frame-ancestors 'none'/);
  });

  it("declares report-uri pointing at /api/csp-report", () => {
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).toMatch(/report-uri \/api\/csp-report/);
  });

  it("does NOT include upgrade-insecure-requests in Report-Only mode (PR #1000)", () => {
    // The CSP spec requires browsers to IGNORE upgrade-insecure-requests
    // when delivered in a Content-Security-Policy-Report-Only header,
    // and to emit a console.error to that effect. That console error
    // tripped every `page loads with no console errors` e2e assertion
    // (about-page, contact-page, sustainability, guides, returns, visit,
    // design-a-room, mobile-hamburger, home-blog-teasers, home-video-
    // showcase, recently-viewed-strip, search-smoke, mascot-card-a11y…)
    // once #999 lifted the 25min e2e timeout and the suite ran to
    // completion. Re-add this directive when CSP flips from Report-Only
    // to enforced (cfw-q2l Phase 2 / 3) — it has no effect here.
    const csp = call().get("Content-Security-Policy-Report-Only") ?? "";
    expect(csp).not.toMatch(/upgrade-insecure-requests/);
  });

  it("preserves the existing security-header baseline", () => {
    const h = call();
    expect(h.get("X-Content-Type-Options")).toBe("nosniff");
    expect(h.get("X-Frame-Options")).toBe("DENY");
    expect(h.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(h.get("Strict-Transport-Security")).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(h.get("X-DNS-Prefetch-Control")).toBe("on");
  });
});
