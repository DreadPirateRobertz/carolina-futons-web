# Full anon /account + /signup click-everything audit

**Author:** cfutons/crew/blaidd
**Date:** 2026-05-23
**Dispatched by:** Stilgar 10:25 + Mayor 10:55 direct dispatch (via melania)
**Site under test:** https://carolina-futons-web.vercel.app (post PR #983, #989; cfw-fpnu PR #976.3 NOT yet shipped — registered-user tour still blocked)
**Method:** Playwright MCP browser drive + `browser_evaluate` + per-state screenshots + console capture.
**Scope this session:** anon paths only (cfw-fpnu still 502, blocks authenticated dashboard tour).

## TL;DR

**3 new beads filed** spanning P1 → P3. **1 critical regression discovered** (same family as the still-open cfw-fpnu — flagged to melania mid-tour).

| Severity | Bead | Title |
|---|---|---|
| **P1** | [cfw-5kdt](#cfw-5kdt) | **Malformed-email sign-in returns 502 instead of 422 — cfw-ipr classifier doesn't catch actual Wix throw shape** |
| P3 | [cfw-6qw9](#cfw-6qw9) | Cookie banner "Manage preferences" navigates to /privacy instead of opening a consent modal |
| P3 | [cfw-vexc](#cfw-vexc) | Additional mobile tap targets <44px — CompareBar Clear (16×26), PWA Install/Not now (32px), nav Close (36px), Subscribe (40px) |

## What was clicked

| Surface | Action | Result | Status |
|---|---|---|---|
| `/account` | Empty submit | API 400 + "Email and password are required." red error | ✓ working |
| `/account` | Malformed email `@@` + any password | **API 502 + generic "Sign-in failed"** | ❌ **cfw-5kdt P1** |
| `/account` | Valid email + wrong password | API 401 + "Email or password is incorrect." | ✓ working |
| `/account` | Click "Forgot your password?" link | Navigates to /account/forgot-password | ✓ working |
| `/account/forgot-password` | Empty submit | "Please enter a valid email address." red error | ✓ working |
| `/account/forgot-password` | Click "Back to sign in" | Returns to /account | ✓ working |
| `/account` | Click "Create one" link | Navigates to /signup | ✓ working |
| `/account` | Click "Go to your dashboard" link | Navigates to /dashboard → bounces back to /account (anon) | ✓ working (cf-o45 + cfw-v9zs known) |
| `/signup` | Mismatched passwords (`abc` / `xyz`) | "Passwords do not match." red — no API call | ✓ working |
| `/signup` | Short password (`abc123` / `abc123`) | "Password must be at least 8 characters." red — no API call | ✓ working |
| `/signup` | Click "Sign in" link | Returns to /account | ✓ working |
| Cookie banner | Click "Manage preferences" | Navigates to `/privacy` (static policy page) | ❌ **cfw-6qw9 P3** |
| `/dashboard/*` (anon, all 6 tabs) | Direct visit | All RSC-redirect to `/account?next=/dashboard` (single hop, no loop) | ✓ working (cfw-v9zs known) |
| Mobile 390 | Tap-target audit via `getBoundingClientRect` | 4+ surfaces below 44px minimum | ❌ **cfw-vexc P3** |

## Defects detail

### cfw-5kdt (P1) — Malformed-email 502

Direct API repro:
```bash
node -e "fetch('https://carolina-futons-web.vercel.app/api/auth/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ email: '@@', password: 'x' }) }).then(async r => console.log(r.status, await r.json()))"
# 502 {"error":"Sign-in failed. Please try again."}
```

Valid-format wrong-password returns the expected 401. Only malformed-format triggers the 502. Same root-cause family as cfw-fpnu (still-open) — Wix's `client.auth.login` throws a TypeError-after-rethrow shape that the cfw-ipr `classifyAuthInputError` doesn't catch. Falls through to `failWith502` + Sentry page on what is actually user-input error.

Fix path: extend `classifyAuthInputError` once melania's Sentry-MCP pull surfaces the actual error payload. Bundle the diag with cfw-fpnu since both need the same Wix-throw shape data.

Flagged to melania mid-audit at 16:48 UTC.

### cfw-6qw9 (P3) — "Manage preferences" → /privacy

The cookie banner's "Manage preferences" link is an `<a href="/privacy">`. Clicking it navigates to the static Privacy Policy page — NOT a consent-categories modal as the copy implies. Standard cookie-banner UX has per-category toggles (analytics / marketing / functional). GDPR / CCPA require granular consent.

Fix: build a `ConsentPreferencesModal` with toggles; wire the link to open it; persist choices in localStorage; respect choices in pixel-gate logic.

### cfw-vexc (P3) — Sub-44px tap targets

Tap-target audit at 390 viewport found multiple interactive elements below WCAG 2.5.5 44×44px:

| Element | Measured |
|---|---|
| CompareBar "Clear N items" button | 16×26 (worst) |
| PWA Install banner "Install" | 32×60 |
| PWA Install banner "Not now" | 32×73 |
| Mobile nav "Close navigation menu" | 36×36 |
| Footer newsletter "Subscribe" button | 40×343 (height below) |
| /account /signup inputs (already cfw-433u) | 38×343 |

Bump each to `min-h-[44px]` (or equivalent). CompareBar clear is the most concerning — 16px is essentially unhittable.

## Cross-cutting confirmations

- `/dashboard/*` anon redirect chain still single-hop to /account?next=/dashboard (cfw-v9zs `next` hardcoded). No loop. Confirmed across all 6 tabs.
- cfw-fpnu still 502 — unverified-account sign-in unfixed. Re-probed at start of audit; melania driving Sentry-MCP pull for the diag payload.
- cf-moyb + cf-lsv4 + cf-o0wt fixes verified visible in chrome/banners.

## What I did NOT click

Blocked on cfw-fpnu PR #976.3 (still 502):
- Successful sign-in flow
- Dashboard tabs (orders / wishlist / preferences / profile / addresses) — full click-everything per tab
- Sign-out + sign-back-in cycle
- Logged-in profile edits / address CRUD / wishlist remove / preference toggles

Will re-tour the moment cfw-fpnu fix lands.

## Methodology footnote

Playwright MCP: `browser_navigate`, `browser_resize`, `browser_take_screenshot` (12 captures saved at `/Users/hal/gt/cfutons/crew/blaidd/qa-click-*.png`), `browser_click`, `browser_type`, `browser_evaluate` for DOM/localStorage inspection + tap-target measurement. Direct API probes via `node --input-type=module -e 'await fetch(...)'`. Console errors captured per page; cross-referenced with the 502 / 400 / 401 status codes to disambiguate validation paths from infrastructure throws.
