import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// ── Constants ─────────────────────────────────────────────────────────

/**
 * Member-gated paths handled by edge redirect (cfw-pe7 revise).
 *
 * Pre-fix the (member)/layout.tsx awaited getMemberSession() and called
 * `redirect("/account?next=/dashboard")` from a Server Component. That
 * RSC redirect ships as `NEXT_REDIRECT;replace;…;307;` in a 200-status
 * HTML body — no `Location` header, no real HTTP 307, and the prerendered
 * shell carries the root `home-loading` skeleton via inherited Suspense.
 * morgott's 14:20 UTC fresh-probe (cfw-pe7 reopen) confirmed all 6
 * `/dashboard/*` routes + `/referral` still exhibit the anti-pattern.
 *
 * Edge-middleware redirect emits a real HTTP 307 with `Location` header,
 * no SSR body, no skeleton leak. This is the cfw-y17d pattern morgott's
 * note pointed at — move the redirect out of the RSC tree entirely.
 *
 * The (member)/layout's SessionGate is left in place as defense-in-depth
 * for the authenticated path (it still validates the session after the
 * cookie-presence gate here).
 */
const MEMBER_GATED_PATH_RE = /^\/(?:dashboard(?:\/|$)|referral(?:\/|$))/;

/**
 * Auth endpoints that need rate-limiting (cfw-h6jm + cfw-voj9).
 *
 * morgott's auth-edge-cases tour confirmed 7 consecutive POSTs returned
 * identical responses on each endpoint with no 429, no backoff, no
 * Retry-After. cfw-h6jm is the brute-force vector on /login;
 * cfw-voj9 is the spam / email-quota-DoS vector on /register +
 * /forgot-password.
 */
const RATE_LIMITED_AUTH_PATHS = new Set<string>([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/forgot-password",
]);

/**
 * Rate-limit window. After RATE_LIMIT_MAX attempts in the window we
 * 429 the request with a Retry-After header. Tuned against the spec's
 * "5 failures in 5min" suggestion. The window is per-IP per-endpoint
 * so a customer hitting /login then /forgot-password is not penalised
 * for using both surfaces legitimately.
 */
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX = 5;

// ── Helpers ────────────────────────────────────────────────────────────

/**
 * Extract the client IP from request headers, preferring `x-forwarded-for`
 * (Vercel sets this) then `x-real-ip`. Strips the proxy chain and trims.
 * Falls back to a fixed sentinel so an unknown-IP request still gets
 * rate-limited rather than slipping past with `undefined` as the key.
 *
 * Trade-off note: if Vercel's edge has multiple instances the same
 * attacker IP can hit each instance's separate counter. This is a
 * best-effort in-instance limiter — not a substitute for an Upstash /
 * Edge Config keyed limiter. cfw-h6jm spec acknowledges this as the
 * "quickest" tier; persistent-store rate-limit is a follow-up.
 *
 * @param req - The incoming Edge request.
 * @returns A non-empty string usable as a rate-limit key segment.
 */
export function getClientIpKey(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const xri = req.headers.get("x-real-ip");
  if (xri && xri.trim()) return xri.trim();
  return "_unknown_";
}

/**
 * Module-scope in-memory rate-limit table. One entry per
 * `${ip}|${path}` key. Eviction is lazy on read.
 *
 * Lives at module scope so it survives across invocations within the
 * same Edge function instance. New instance = new map (cold start
 * resets the counter), which is the acceptable cost of the
 * no-external-store path.
 */
const rateLimitMap = new Map<string, { count: number; windowStart: number }>();

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

/**
 * Sliding-window counter (per IP, per endpoint). Returns whether the
 * request is allowed and, if denied, how long the caller should wait
 * before retrying. The only side effect is mutating the module-scope
 * counter map for an allowed request inside an active window.
 *
 * @param key - Stable rate-limit key (e.g. `${ip}|${path}`).
 * @param now - Current epoch ms. Injected for testability.
 * @returns Allowed/denied verdict plus a Retry-After hint on denial.
 */
export function checkRateLimit(
  key: string,
  now: number = Date.now(),
): RateLimitResult {
  const entry = rateLimitMap.get(key);
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateLimitMap.set(key, { count: 1, windowStart: now });
    return { allowed: true };
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((entry.windowStart + RATE_LIMIT_WINDOW_MS - now) / 1000),
    );
    return { allowed: false, retryAfterSeconds };
  }
  entry.count += 1;
  return { allowed: true };
}

/**
 * Test-only: clear the rate-limit map so each unit test starts from a
 * known state. The internal Map intentionally stays module-scope rather
 * than exposed; this helper keeps the seam explicit.
 */
export function __resetRateLimitForTests(): void {
  rateLimitMap.clear();
}

/**
 * @returns true if the request path falls under the member-gated tree.
 *   Matches `/dashboard`, `/dashboard/<anything>`, `/referral`, and
 *   `/referral/<anything>`. Does NOT match `/dashboardish-other` —
 *   the trailing `(?:\/|$)` anchor prevents prefix-spoof matches.
 */
export function isMemberGatedPath(pathname: string): boolean {
  return MEMBER_GATED_PATH_RE.test(pathname);
}

/**
 * Build the sign-in redirect target with a `?next=` round-trip parameter
 * preserving the original path + query. The route handler (post-sign-in)
 * uses this to navigate the member back to where they were.
 *
 * @param req - The incoming request whose URL we redirect away from.
 * @returns An absolute URL pointing at `/account?next=<original-path+search>`.
 */
function buildSignInRedirect(req: NextRequest): URL {
  const original = req.nextUrl.pathname + req.nextUrl.search;
  const target = req.nextUrl.clone();
  target.pathname = "/account";
  target.search = `?next=${encodeURIComponent(original)}`;
  return target;
}

/**
 * Apply the security-header bag to a response. Extracted from the
 * inline middleware body so the cfw-pe7 redirect / cfw-h6jm rate-limit
 * paths can return early without dragging the full header set onto a
 * redirect or 429 response that doesn't render content.
 */
function applySecurityHeaders(res: NextResponse): NextResponse {
  // Prevent MIME-type sniffing.
  res.headers.set("X-Content-Type-Options", "nosniff");
  // Block clickjacking — no iframing from any origin.
  res.headers.set("X-Frame-Options", "DENY");
  // Limit referrer to origin on cross-origin requests.
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // Force HTTPS for 1 year, include subdomains.
  // Intentionally omits `preload` until DNS cutover is confirmed complete and
  // all subdomains are HTTPS-clean — preload registration is irreversible for
  // months once submitted to hstspreload.org.
  res.headers.set(
    "Strict-Transport-Security",
    "max-age=31536000; includeSubDomains",
  );
  // Restrict unused browser features. `payment=()` disables the Payment
  // Request API — checkout is a full redirect to Wix, not a browser-native
  // payment sheet. `browsing-topics=()` opts out of the Privacy Sandbox Topics
  // API (successor to the now-deprecated FLoC / `interest-cohort`).
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), interest-cohort=(), browsing-topics=()",
  );
  // Re-enable DNS prefetching for links on the page (browsers suppress it by
  // default on HTTPS; explicit `on` restores the performance benefit).
  res.headers.set("X-DNS-Prefetch-Control", "on");
  // cfw-q2l Phase 1 — report-only Content-Security-Policy. Browsers
  // evaluate the policy but do NOT block; violations are POSTed to the
  // report-uri so we can enumerate every script/style/img/connect source
  // the site actually uses before flipping to enforce in Phase 2.
  //
  // WHY 'unsafe-inline' on script-src: 12 sites use dangerouslySetInnerHTML
  // for analytics bootstraps (GA4, Meta fbq, TikTok ttq, Pinterest pintrk,
  // ConsentMode). Phase 3 will replace with nonce-based once middleware
  // generates a per-request nonce and the App Router shell injects it.
  // 'unsafe-eval' is allowed because @wix/sdk uses Function() in some
  // runtime code paths — Phase 2 will narrow this once the violation log
  // confirms which surfaces actually need it.
  //
  // report-uri points at our own /api/csp-report stub which logs to
  // stdout (Vercel log retention). Sentry CSP-endpoint wiring is a
  // follow-up — keeping the destination same-origin means no CORS
  // permissions to negotiate and no external dep on a Sentry config.
  res.headers.set(
    "Content-Security-Policy-Report-Only",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://connect.facebook.net https://www.facebook.com https://analytics.tiktok.com https://*.tiktokcdn.com https://ct.pinterest.com https://*.pinimg.com https://challenges.cloudflare.com https://*.sentry-cdn.com https://*.sentry.io",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://static.wixstatic.com https://video.wixstatic.com https://www.facebook.com https://ct.pinterest.com https://www.google-analytics.com https://stats.g.doubleclick.net",
      "font-src 'self' data:",
      "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://stats.g.doubleclick.net https://connect.facebook.net https://www.facebook.com https://analytics.tiktok.com https://ct.pinterest.com https://users.wix.com https://*.wixstatic.com https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io",
      // cfw-q2l: Google Maps iframe on /visit + Facebook Pixel iframe site-wide.
      // Cloudflare = Turnstile widget. Each frame source is a deliberate
      // integration — re-evaluate when adding embeds to keep this tight.
      // cfw-oh70: /visit uses <iframe src="https://maps.google.com/maps?...&output=embed">,
      // which is a different origin from www.google.com. maps.googleapis.com is
      // included so the embed's internal tile/asset sub-frames don't pop the
      // policy when Phase 2 enforcement flips.
      "frame-src 'self' https://challenges.cloudflare.com https://www.google.com https://maps.google.com https://maps.googleapis.com https://www.facebook.com",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      // cfw-q2l: users.wix.com = Wix auth POST; facebook.com = Pixel server-side
      // hit (POST to /tr/). Both are explicit integrations.
      "form-action 'self' https://users.wix.com https://www.facebook.com",
      "frame-ancestors 'none'",
      // NOTE: `upgrade-insecure-requests` is intentionally omitted from the
      // Report-Only policy. Browsers ignore that directive in report-only
      // mode per the CSP spec, and emit a console error on every page load:
      // "The Content Security Policy directive 'upgrade-insecure-requests'
      // is ignored when delivered in a report-only policy." That cascade
      // tripped every "no console errors" e2e assertion (about-page,
      // contact-page, sustainability, guides, returns, visit, design-a-room…)
      // once #999 lifted the 25min timeout and the suite ran to completion.
      // Re-add it when CSP flips from Report-Only to enforced — it's only
      // effective there.
      "report-uri /api/csp-report",
    ].join("; "),
  );
  return res;
}

// ── Entry point ────────────────────────────────────────────────────────

/** Cookie that the auth/login + auth/session routes set on success. */
const SESSION_COOKIE_NAME = "wix-session";

export function middleware(req: NextRequest) {
  const pathname = req.nextUrl.pathname;

  // cfw-pe7 revise — edge-level redirect for the (member) tree.
  // Anonymous visitors to /dashboard/*, /referral/* get a real 307 +
  // Location: /account?next=<original-path>. Pre-fix the (member)/layout's
  // RSC `redirect()` produced a 200-status HTML body carrying the redirect
  // template + the root home-loading skeleton. Middleware runs at the Edge
  // before the route renders, so no SSR body and no skeleton leak. The
  // (member)/layout's SessionGate stays as defense-in-depth for the
  // authenticated path.
  if (isMemberGatedPath(pathname)) {
    const session = req.cookies.get(SESSION_COOKIE_NAME);
    if (!session?.value) {
      return NextResponse.redirect(buildSignInRedirect(req), 307);
    }
  }

  // cfw-h6jm + cfw-voj9 — rate-limit /api/auth/{login,register,forgot-password}.
  // Best-effort in-instance counter: 5 attempts per IP per 5-minute window.
  // 6th+ attempt returns 429 with Retry-After. See checkRateLimit + the
  // RATE_LIMITED_AUTH_PATHS set for the rationale comment and the
  // in-instance vs persistent-store trade-off.
  if (RATE_LIMITED_AUTH_PATHS.has(pathname)) {
    const ip = getClientIpKey(req);
    const verdict = checkRateLimit(`${ip}|${pathname}`);
    if (!verdict.allowed) {
      const body = JSON.stringify({
        error: "Too many requests. Please wait a moment and try again.",
      });
      return new NextResponse(body, {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(verdict.retryAfterSeconds),
          // Don't leak this 429 to the public CDN — keep it per-IP.
          "Cache-Control": "private, no-store",
        },
      });
    }
  }

  return applySecurityHeaders(NextResponse.next());
}

export const config = {
  // Same matcher as before — keep the static-asset short-circuit. Both
  // the cfw-pe7 redirect block and the cfw-h6jm rate-limit block are
  // pathname-gated inside the handler, so the matcher stays broad.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
